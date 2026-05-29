// In-memory SSE clients and job queue
const clients = new Map(); // jobId -> res (SSE response)

function addSSEClient(jobId, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  clients.set(jobId, res);
  res.on('close', () => clients.delete(jobId));
}

function emit(jobId, event, data) {
  const res = clients.get(jobId);
  if (res) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}

function emitToAll(event, data) {
  clients.forEach((res) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  });
}

function closeSSE(jobId) {
  const res = clients.get(jobId);
  if (res) {
    res.end();
    clients.delete(jobId);
  }
}

module.exports = { addSSEClient, emit, emitToAll, closeSSE };
