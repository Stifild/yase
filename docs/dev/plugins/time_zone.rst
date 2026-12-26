.. _time zone plugin:

=========
Time Zone
=========

.. automodule:: searx.plugins.time_zone
   :members:

The plugin emits a :py:class:`~searx.result_types.answer.TimeZoneAnswer` with
the IANA zone name and the current UTC offset; the client renders a clock that
can be shifted by hours (`answer/time_zone.html`).
