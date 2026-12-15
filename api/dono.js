// Modo dono por senha.
// A senha e a chave do GitHub ficam nas configurações deste projeto na Vercel
// (Settings → Environment Variables), nunca no navegador:
//   DONO_SENHA    senha do dono deste site (pode ter mais de uma, separadas por vírgula)
//   GITHUB_TOKEN  chave do GitHub com Contents "Read and write" só no repositório deste site
// Opcionais: GH_OWNER, GH_REPO, GH_PATH (padrão: o repositório ligado a este projeto / precos.json)
const crypto = require('crypto');

const OWNER = process.env.GH_OWNER || process.env.VERCEL_GIT_REPO_OWNER || 'KaTsUr1369';
const REPO = process.env.GH_REPO || process.env.VERCEL_GIT_REPO_SLUG || 'forja';
const FILE = process.env.GH_PATH || 'precos.json';
const MAX_BYTES = 600 * 1024;

function senhaOk(s) {
  const lista = (process.env.DONO_SENHA || '').split(',').map(x => x.trim()).filter(Boolean);
  const a = crypto.createHash('sha256').update(String(s || '')).digest();
  return lista.some(p => crypto.timingSafeEqual(a, crypto.createHash('sha256').update(p).digest()));
}

async function gh(method, body) {
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}`, {
    method,
    headers: {
      Authorization: 'Bearer ' + process.env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'noveris-dono',
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) { const e = new Error('github'); e.status = r.status; throw e; }
  return r.json();
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'metodo' });
  if (!process.env.DONO_SENHA || !process.env.GITHUB_TOKEN) return res.status(503).json({ erro: 'config' });

  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body || '{}'); } catch (e) { body = {}; }
  body = body || {};

  if (!senhaOk(body.senha)) {
    await new Promise(r => setTimeout(r, 1500)); // atrasa quem tenta adivinhar
    return res.status(401).json({ erro: 'senha' });
  }
  if (body.acao === 'entrar') return res.status(200).json({ ok: true });

  if (body.acao === 'publicar') {
    const cfg = body.cfg;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return res.status(400).json({ erro: 'dados' });
    const texto = JSON.stringify(cfg, null, 1);
    if (Buffer.byteLength(texto) > MAX_BYTES) return res.status(413).json({ erro: 'grande' });
    try {
      const atual = await gh('GET');
      await gh('PUT', {
        message: 'Atualiza preços pelo modo dono',
        content: Buffer.from(texto, 'utf8').toString('base64'),
        sha: atual.sha
      });
      return res.status(200).json({ ok: true });
    } catch (e) {
      return res.status(502).json({ erro: 'github', status: e.status || 0 });
    }
  }
  return res.status(400).json({ erro: 'acao' });
};
