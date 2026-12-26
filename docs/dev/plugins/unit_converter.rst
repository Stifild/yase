.. _unit converter plugin:

==============
Unit Converter
==============

.. automodule:: searx.plugins.unit_converter
   :members:

The plugin emits a :py:class:`~searx.result_types.answer.UnitConversionAnswer`:
a simple text answer for clients without JavaScript plus the linear SI
definitions of the common units of the same dimension, which the client uses
for an interactive converter (`answer/units.html`).
