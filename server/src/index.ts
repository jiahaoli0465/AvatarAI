import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

const PORT = process.env.PORT || 4000;

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'voice-agent-server' });
});

// Generate ephemeral client token for OpenAI Realtime API
app.post('/api/realtime/token', async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res
        .status(500)
        .json({ error: 'OPENAI_API_KEY is not set on server' });
    }
    console.log('connecting to realtime api');

    const model = (req.body?.model as string) || 'gpt-realtime';
    const session = {
      type: 'realtime',
      model,
      // You can add provider-specific options here if needed
    };

    const resp = await fetch(
      'https://api.openai.com/v1/realtime/client_secrets',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ session }),
      }
    );

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(resp.status).send(text);
    }

    const data = await resp.json();
    return res.json(data);
  } catch (err: any) {
    return res
      .status(500)
      .json({ error: err?.message || 'Failed to mint realtime token' });
  }
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${PORT}`);
});
