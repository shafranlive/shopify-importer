#!/bin/bash
echo "🚀 Starting Shopify Importer..."
echo ""

# Install deps if needed
if [ ! -d "node_modules" ]; then
  echo "📦 Installing backend dependencies..."
  npm install
fi

if [ ! -d "client/node_modules" ]; then
  echo "📦 Installing frontend dependencies..."
  cd client && npm install && cd ..
fi

echo ""
echo "✅ Starting servers..."
echo "   Backend → http://localhost:3001"
echo "   Frontend → http://localhost:5173"
echo ""

# Start both
node server/index.js &
BACKEND_PID=$!

cd client && npx vite --port 5173 &
FRONTEND_PID=$!

# Handle Ctrl+C
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" SIGINT SIGTERM

echo "Press Ctrl+C to stop."
wait
