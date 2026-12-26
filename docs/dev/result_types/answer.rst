.. _result_types.answer:

==============
Answer Results
==============

The :ref:`area answer results` is an area in which additional information can
be displayed.

.. automodule:: searx.result_types.answer

The :py:class:`~searx.result_types.answer.UnitConversionAnswer` and
:py:class:`~searx.result_types.answer.TimeZoneAnswer` types carry structured
data for the interactive answer widgets in the ``simple`` theme.  Their
templates (``answer/units.html``, ``answer/time_zone.html``) render a static
fallback and the client attaches interactivity via the
``data-answer-widget`` attribute.
