# Rave Multiverso

Festa darkpsy/psycore em 3D, multiplayer, que roda no navegador (three.js r128). Os jogadores criam o próprio personagem, dançam, sentam e fumam. DJs tocam músicas de arquivo ou de links do YouTube/SoundCloud, e o VJ comanda a projeção e os filtros. O admin escolhe dia ou noite, define quem é DJ ou VJ e pode "oferecer" efeitos de tela pros jogadores.

## Pastas

| Pasta | O que é |
|---|---|
| `site/` | Versão completa pra hospedar: login, banco e músicas no Supabase. Veja `site/COMO-PUBLICAR.md`. |
| `teste/` | Versão sem login pra testar no navegador. Abra com qualquer servidor estático; cada aba é um jogador. |
| `artifact/` | Página única original, a que roda como artifact do Claude. |

## Rodar a versão de teste

```bash
cd teste
python3 -m http.server 8000
# abra http://localhost:8000
```

## Publicar a versão completa

1. Crie um projeto no Supabase e rode `site/supabase.sql` no SQL Editor.
2. Preencha `site/config.js` com a URL do projeto, a chave **anon public** e os e-mails dos admins.
3. Publique a pasta `site/` em qualquer host estático (Netlify, Vercel, GitHub Pages…).

A chave anon do Supabase é pública por natureza: quem protege os dados são as regras (RLS) do `supabase.sql`. Nunca coloque a chave `service_role` no `config.js`.

## Créditos

- Árvores, palmeiras, cogumelos, flores e plantas: [low-poly-asset-packs](https://github.com/flo-bit/low-poly-asset-packs) de flo-bit, licença CC0.
- Personagens e danças: gerados com Meshy.
- three.js (MIT) e supabase-js (MIT).
