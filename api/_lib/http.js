export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function readBody(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? safeJson(req.body) : req.body || {};
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return safeJson(raw);
}

function safeJson(s) {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}
