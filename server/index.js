import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3000;
const { server } = createApp();
server.listen(port, () => console.log(`Roda de Bobo · Sala de Aula rodando em http://localhost:${port}`));
