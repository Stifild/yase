# SPDX-License-Identifier: AGPL-3.0-or-later
# pylint: disable=missing-module-docstring,disable=missing-class-docstring,invalid-name

import searx.plugins
import searx.preferences

from searx.extended_types import sxng_request
from searx.result_types import UnitConversionAnswer

from tests import SearxTestCase
from .test_plugins import do_post_search


class PluginUnitConverterTest(SearxTestCase):

    def setUp(self):
        super().setUp()
        engines = {}

        self.storage = searx.plugins.PluginStorage()
        self.storage.load_settings({"searx.plugins.unit_converter.SXNGPlugin": {"active": True}})
        self.storage.init(self.app)
        self.pref = searx.preferences.Preferences(["simple"], ["general"], engines, self.storage)
        self.pref.parse_dict({"locale": "en"})

    def _answers(self, query, **kwargs):
        with self.app.test_request_context():
            sxng_request.preferences = self.pref
            search = do_post_search(query, self.storage, **kwargs)
            return list(search.result_container.answers)

    def test_plugin_store_init(self):
        self.assertEqual(1, len(self.storage))

    def test_km_to_mi(self):
        answers = self._answers("10 km to mi")
        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertIsInstance(answer, UnitConversionAnswer)
        self.assertEqual(answer.value, 10.0)
        self.assertEqual(answer.source, "km")
        self.assertEqual(answer.target, "mi")
        self.assertAlmostEqual(answer.result, 6.2137119224, places=6)
        self.assertEqual(answer.si_name, "Q11573")
        self.assertEqual(answer.answer, "6.2137119224 mi")
        self.assertTrue(answer.interactive)

        symbols = [unit.symbol for unit in answer.units]
        self.assertIn("km", symbols)
        self.assertIn("mi", symbols)
        self.assertIn("m", symbols)

    def test_celsius_to_fahrenheit(self):
        answers = self._answers("100 °C to °F")
        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertIsInstance(answer, UnitConversionAnswer)
        self.assertAlmostEqual(answer.result, 212.0, places=6)
        celsius = next(unit for unit in answer.units if unit.symbol == "°C")
        self.assertAlmostEqual(celsius.factor, 1.0)
        self.assertAlmostEqual(celsius.offset, 273.15)

    def test_wrong_dimension(self):
        self.assertEqual(self._answers("10 km to kg"), [])

    def test_not_a_conversion(self):
        self.assertEqual(self._answers("foo bar baz"), [])

    def test_second_page(self):
        self.assertEqual(self._answers("10 km to mi", pageno=2), [])

    def test_decimal_comma(self):
        self.pref.parse_dict({"locale": "de"})
        answers = self._answers("1,5 km to m")
        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertIsInstance(answer, UnitConversionAnswer)
        self.assertAlmostEqual(answer.value, 1.5)
        self.assertAlmostEqual(answer.result, 1500.0)
        self.assertEqual(answer.answer, "1.500 m")

    def test_non_linear_unit_is_not_interactive(self):
        answers = self._answers("5 Bft to m/s")
        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertIsInstance(answer, UnitConversionAnswer)
        self.assertFalse(answer.interactive)
        self.assertNotIn("Bft", [unit.symbol for unit in answer.units])

    def test_template_rendering(self):
        result = self.client.post("/search", data={"q": "10 km to mi"})
        self.assertEqual(result.status_code, 200)
        self.assertIn(b'data-answer-widget="unit"', result.data)
        self.assertIn(b'class="answer-widget-select answer-unit-source"', result.data)
        self.assertIn(b"6.2137119224 mi", result.data)

    def test_json_serialization(self):
        result = self.client.post("/search", data={"q": "10 km to mi", "format": "json"})
        self.assertEqual(result.status_code, 200)
        answers = result.get_json()["answers"]
        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertEqual(answer["template"], "answer/units.html")
        self.assertEqual(answer["source"], "km")
        self.assertEqual(answer["target"], "mi")
        self.assertAlmostEqual(answer["result"], 6.2137119224, places=6)
        self.assertTrue(answer["interactive"])
        self.assertIn("km", [unit["symbol"] for unit in answer["units"]])
