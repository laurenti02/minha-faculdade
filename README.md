# Minha faculdade

**No ar:** https://minha-faculdade-ten.vercel.app

App de prazos, disciplinas e mensalidades, com avisos no celular 7 dias antes.

- `public/` telas do app instalável; `api/index.js` servidor; `extensao/` extensão do Chrome que lê o portal da ETEP.
- **Publicar:** importe na Vercel e conecte um banco Neon (cria `DATABASE_URL`). As tabelas são criadas sozinhas. Opcional: `CRON_SECRET`.
- **Primeiro acesso:** a primeira pessoa a abrir o app cria o acesso; depois disso o cadastro fecha. Crie logo após publicar.
- **Avisos:** a Vercel chama `/api/cron` uma vez por dia, por volta das 8h20 de Brasília.
- **Esqueci a senha:** no Neon, rode `delete from usuarios; delete from sessoes;` e crie o acesso de novo. Os prazos continuam.
- **Mudou a extensão?** Gere `public/extensao.zip` de novo a partir de `extensao/`.
- **Testes:** `node dev.js` com um banco vazio em `DATABASE_URL`, depois `npm test`.
