.. _plugins.ai_answer:

=========
AI answer
=========

.. automodule:: searx.plugins.ai_answer
   :members:

The ``full`` tier offers an optional "Detailed overview": the model plans up
to three sub-queries, the client sends them to this instance's
``/search?format=json`` (so the query stays on the instance), and the answer
is written as Markdown chapters over the merged sources.  If the plan is not
valid JSON, the JSON format is disabled (403), the limiter answers (429) or
the network fails, the plugin falls back to the short single-pass answer.
The overview is client-side only: no server code runs the model.
