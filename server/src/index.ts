import { WebSocketServer } from 'ws';
import { NET } from '@sehwa/shared/constants';

const port = Number(process.env.PORT ?? NET.PORT);
const wss = new WebSocketServer({ port });

wss.on('listening', () => {
  console.log(`listening ${port}`);
});

wss.on('connection', (socket) => {
  socket.on('error', (err) => console.error('socket error', err));
});
