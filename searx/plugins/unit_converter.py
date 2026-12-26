# SPDX-License-Identifier: AGPL-3.0-or-later
"""A plugin for converting measured values from one unit to another unit (a
unit converter).

The plugin looks up the symbols (given in the query term) in a list of
converters, each converter is one item in the list (compare
:py:obj:`ADDITIONAL_UNITS`).  If the symbols are ambiguous, the matching units
of measurement are evaluated.  The weighting in the evaluation results from the
sorting of the :py:obj:`list of unit converters<symbol_to_si>`.
"""

import typing
import re
import babel.numbers

from flask_babel import gettext, get_locale

from searx.wikidata_units import family_symbols, linear_conversion, symbol_to_si
from searx.plugins import Plugin, PluginInfo
from searx.result_types import EngineResults, UnitConversionAnswer

if typing.TYPE_CHECKING:
    from searx.search import SearchWithPlugins
    from searx.extended_types import SXNG_Request
    from searx.plugins import PluginCfg


CONVERT_KEYWORDS = ["in", "to", "as"]


class SXNGPlugin(Plugin):
    """Convert between units.  The result is displayed in area for the
    "answers".
    """

    id = "unit_converter"

    def __init__(self, plg_cfg: "PluginCfg") -> None:
        super().__init__(plg_cfg)

        self.info = PluginInfo(
            id=self.id,
            name=gettext("Unit converter plugin"),
            description=gettext("Convert between units"),
            preference_section="general",
        )

    def post_search(self, request: "SXNG_Request", search: "SearchWithPlugins") -> EngineResults:
        results = EngineResults()

        # only convert between units on the first page
        if search.search_query.pageno > 1:
            return results

        query = search.search_query.query
        query_parts = query.split(" ")

        if len(query_parts) < 3:
            return results

        for query_part in query_parts:
            for keyword in CONVERT_KEYWORDS:
                if query_part == keyword:
                    from_query, to_query = query.split(keyword, 1)
                    answer = _parse_text_and_convert(from_query.strip(), to_query.strip())
                    if answer:
                        results.add(answer)

        return results


# inspired from https://stackoverflow.com/a/42475086
RE_MEASURE = r'''
(?P<sign>[-+]?)         # +/- or nothing for positive
(\s*)                   # separator: white space or nothing
(?P<number>[\d\.,]*)    # number: 1,000.00 (en) or 1.000,00 (de)
(?P<E>[eE][-+]?\d+)?    # scientific notation: e(+/-)2 (*10^2)
(\s*)                   # separator: white space or nothing
(?P<unit>\S+)           # unit of measure
'''

# Commonly used units of a SI dimension, shown in the interactive widget.
COMMON_UNITS: dict[str, list[str]] = {
    "Q11573": ["m", "km", "cm", "mm", "mi", "ft", "in", "yd", "au", "l.y.", "pc", "nm", "μm"],
    "Q11570": ["kg", "g", "mg", "μg", "lb", "oz", "st", "ct", "T", "Mt", "kt"],
    "Q11574": ["s", "ms", "min", "h", "d", "a", "y", "ns", "μs"],
    "Q25517": [
        "L",
        "ml",
        "μl",
        "m³",
        "cm³",
        "gal (US)",
        "gal (UK)",
        "liq qt (US)",
        "fl oz (US)",
        "cup (US)",
        "ft³",
        "in³",
    ],
    "Q182429": ["km/h", "m/s", "mi/h", "kn", "fps", "m/min", "cm/s", "km/s"],
    "Q25343": ["m²", "km²", "cm²", "ha", "acre", "ft²", "in²", "yd²", "mi²"],
    "Q25269": ["J", "kJ", "cal", "kcal", "kWh", "W h", "eV", "BTU (IT)", "MJ", "GJ"],
    "Q25236": ["W", "mW", "μW", "MW", "GW", "hp"],
    "Q44395": ["Pa", "kPa", "hPa", "MPa", "bar", "atm", "Torr", "psi", "cm Hg", "mm H2O", "m H₂O"],
    "Q39369": ["Hz", "kHz", "MHz", "GHz", "THz", "bpm"],
    "Q11579": ["K", "°C", "°F", "°R"],
}
"""Unit symbols offered by the interactive converter, per SI dimension.  The
value is only a starting list: the source and target from the query are always
added when missing, and units without a linear definition are skipped."""


def _family_units(si_name: str, source: str, target: str) -> list[UnitConversionAnswer.Unit]:
    """Units of the dimension *si_name* with their linear SI definition."""
    symbols = family_symbols(si_name, [*COMMON_UNITS.get(si_name, ()), source, target])
    symbols = list(dict.fromkeys(symbols))  # drop duplicates, keep order
    for symbol in (source, target):
        if symbol and symbol not in symbols:
            symbols.append(symbol)

    units = []
    for symbol in symbols:
        linear = linear_conversion(si_name, symbol)
        if linear is None:
            continue
        factor, offset = linear
        units.append(UnitConversionAnswer.Unit(symbol=symbol, factor=factor, offset=offset))
    return units


def _parse_text_and_convert(from_query, to_query) -> UnitConversionAnswer | None:

    # pylint: disable=too-many-branches,too-many-locals

    if not (from_query and to_query):
        return None

    measured = re.match(RE_MEASURE, from_query, re.VERBOSE)
    if not (measured and measured.group('number'), measured.group('unit')):
        return None

    # Symbols are not unique, if there are several hits for the from-unit, then
    # the correct one must be determined by comparing it with the to-unit
    # https://github.com/searxng/searxng/pull/3378#issuecomment-2080974863

    # first: collecting possible units

    source_list, target_list = [], []

    for symbol, si_name, from_si, to_si, orig_symbol in symbol_to_si():

        if symbol == measured.group('unit'):
            source_list.append((si_name, to_si, orig_symbol))
        if symbol == to_query:
            target_list.append((si_name, from_si, orig_symbol))

    if not (source_list and target_list):
        return None

    source_to_si = target_from_si = source_symbol = target_symbol = si_name = None

    # second: find the right unit by comparing list of from-units with list of to-units

    for source in source_list:
        for target in target_list:
            if source[0] == target[0]:  # compare si_name
                si_name = source[0]
                source_to_si = source[1]
                source_symbol = source[2]
                target_from_si = target[1]
                target_symbol = target[2]

    if source_to_si is None or target_from_si is None or si_name is None:
        return None
    if source_symbol is None or target_symbol is None:
        return None

    _locale = get_locale() or 'en_US'

    raw_value = measured.group('sign') + measured.group('number') + (measured.group('E') or '')
    number = babel.numbers.parse_decimal(raw_value, locale=_locale)
    value = float(number)

    # convert value to SI unit

    if isinstance(source_to_si, (float, int)):
        si_value = value * source_to_si
    else:
        si_value = source_to_si(value)

    # convert value from SI unit to target unit

    if isinstance(target_from_si, (float, int)):
        result = float(si_value) * target_from_si
    else:
        result = target_from_si(float(si_value))

    if measured.group('E'):
        # when incoming notation is scientific, outgoing notation is scientific
        result_text = babel.numbers.format_scientific(result, locale=_locale)
    else:
        result_text = babel.numbers.format_decimal(result, locale=_locale, format='#,##0.##########;-#')

    units = _family_units(si_name, source_symbol, target_symbol)
    selectable = {unit.symbol for unit in units}

    return UnitConversionAnswer(
        answer=f'{result_text} {target_symbol}',
        value=value,
        source=source_symbol,
        target=target_symbol,
        result=result,
        si_name=si_name,
        units=units,
        interactive=source_symbol in selectable and target_symbol in selectable,
    )
