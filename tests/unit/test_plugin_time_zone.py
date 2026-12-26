# SPDX-License-Identifier: AGPL-3.0-or-later
# pylint: disable=missing-module-docstring,disable=missing-class-docstring,invalid-name

import mock

import searx.plugins
import searx.preferences

from searx.extended_types import sxng_request
from searx.result_types import TimeZoneAnswer
from searx.weather import GeoLocation

from tests import SearxTestCase
from .test_plugins import do_post_search


def _berlin():
    return GeoLocation(
        name="Berlin",
        latitude=52.52,
        longitude=13.41,
        elevation=74.0,
        country_code="DE",
        timezone="Europe/Berlin",
    )


class PluginTimeZoneTest(SearxTestCase):

    def setUp(self):
        super().setUp()
        engines = {}

        self.storage = searx.plugins.PluginStorage()
        self.storage.load_settings({"searx.plugins.time_zone.SXNGPlugin": {"active": True}})
        self.storage.init(self.app)
        self.pref = searx.preferences.Preferences(["simple"], ["general"], engines, self.storage)
        self.pref.parse_dict({"locale": "en"})

    def test_plugin_store_init(self):
        self.assertEqual(1, len(self.storage))

    def test_time_berlin(self):
        with mock.patch.object(GeoLocation, "by_query", return_value=_berlin()):
            with self.app.test_request_context():
                sxng_request.preferences = self.pref
                search = do_post_search("time Berlin", self.storage)
                answers = list(search.result_container.answers)

        self.assertEqual(len(answers), 1)
        answer = answers[0]
        self.assertIsInstance(answer, TimeZoneAnswer)
        self.assertEqual(answer.timezone, "Europe/Berlin")
        self.assertTrue(answer.text.startswith("Europe/Berlin:"))
        self.assertIn(answer.utc_offset_minutes, (60, 120))

    def test_template_rendering(self):
        with mock.patch.object(GeoLocation, "by_query", return_value=_berlin()):
            result = self.client.post("/search", data={"q": "time Berlin"})

        self.assertEqual(result.status_code, 200)
        self.assertIn(b'data-answer-widget="timezone"', result.data)
        self.assertIn(b"Europe/Berlin", result.data)

    def test_no_location(self):
        with mock.patch.object(GeoLocation, "by_query", side_effect=ValueError("unknown")):
            with self.app.test_request_context():
                sxng_request.preferences = self.pref
                search = do_post_search("time Nowherevillexyz", self.storage)
                answers = list(search.result_container.answers)

        self.assertEqual(answers, [])
