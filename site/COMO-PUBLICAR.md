# Rave Multiverso: como colocar no ar

São duas contas gratuitas: o **Supabase** guarda login, músicas e a pista em tempo real, e a **Netlify** (ou Cloudflare Pages) serve o site.

## 1. Supabase (login, banco e músicas)
1. Crie uma conta em https://supabase.com e um projeto novo (região São Paulo, se aparecer).
2. Abra **SQL Editor > New query**, cole todo o arquivo `supabase.sql`, troque `seu-email@exemplo.com` pelo seu e-mail e clique em **Run**.
3. Em **Project Settings > API**, copie a **Project URL** e a chave **anon public**.
4. Abra `config.js` neste pacote e cole:
   - `SUPABASE_URL`: a Project URL
   - `SUPABASE_ANON_KEY`: a chave anon public (essa chave é feita pra ficar no site; nunca use a `service_role`)
   - Quem é admin vem da tabela `admins` do Supabase (o e-mail que você colocou no `supabase.sql`). Pra adicionar outro admin, rode no SQL Editor: `insert into public.admins(email) values ('email@dele.com');`
5. Para testar rápido, em **Authentication > Sign In / Providers > Email** você pode desligar **Confirm email**. Deixe ligado quando abrir pra galera.

## 2. Hospedar o site
**Mais fácil (Netlify Drop):** entre em https://app.netlify.com/drop e arraste a pasta inteira (com `index.html`, `login.html`, `assets/`, `vendor/`...). Em segundos você recebe um endereço tipo `https://nome.netlify.app`.

**Alternativa (Cloudflare Pages):** Workers & Pages > Create > Pages > Upload assets, e envie a pasta.

## 3. Ligar o endereço no Supabase
Em **Authentication > URL Configuration**:
- **Site URL**: o endereço do site (ex.: `https://nome.netlify.app/index.html`)
- **Redirect URLs**: adicione `https://nome.netlify.app/*`

Pronto: abra o endereço, crie sua conta em `login.html` e entre na pista.

## O que muda em relação à versão do Claude
- **MP3 funciona**: o DJ envia MP3, MP4, WebM, M4A, OGG ou WAV (até 50 MB) e toca pra todo mundo no mesmo ponto, usando o relógio do servidor.
- **YouTube e SoundCloud tocam dentro do jogo**, num player pequeno no canto, sincronizado: quem entra depois cai no mesmo trecho. Alguns vídeos do YouTube proíbem tocar fora do site deles; nesses, use "Abrir no YouTube".
- **Login próprio**, com e-mail e senha, criar conta e "esqueci a senha". Botão **Sair** no topo.

## Limites do plano grátis
- Supabase: 1 GB de músicas, 5 GB de tráfego por mês; o projeto **pausa depois de 1 semana sem uso** (é só reativar no painel).
- Para atualizar o site depois, arraste a pasta de novo na Netlify (ou suba de novo no Cloudflare).
