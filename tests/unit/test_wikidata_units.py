# SPDX-License-Identifier: AGPL-3.0-or-later
# pylint: disable=missing-module-docstring,disable=missing-class-docstring,invalid-name

from searx.wikidata_units import family_symbols, linear_conversion

from tests import SearxTestCase


class WikiDataUnitsTestCase(SearxTestCase):

    def test_linear_factor(self):
        self.assertEqual(linear_conversion("Q11573", "km"), (1000.0, 0.0))

    def test_linear_celsius(self):
        factor, offset = linear_conversion("Q11579", "°C")
        self.assertAlmostEqual(factor, 1.0)
        self.assertAlmostEqual(offset, 273.15)

    def test_linear_fahrenheit(self):
        factor, offset = linear_conversion("Q11579", "°F")
        self.assertAlmostEqual(factor, 5 / 9)
        self.assertAlmostEqual(offset, (459.67) * 5 / 9)

    def test_non_linear_beaufort(self):
        self.assertIsNone(linear_conversion("Q182429", "Bft"))

    def test_unknown_symbol(self):
        self.assertIsNone(linear_conversion("Q11573", "not-a-unit"))

    def test_family_symbols(self):
        self.assertEqual(family_symbols("Q11573", ["km", "kg", "mi", "unknown"]), ["km", "mi"])
