#!/usr/bin/env node
/**
 * Convert the Markdown documentation into self-contained HTML pages.
 *
 * Why standalone HTML and not on-the-fly rendering from Markdown?
 * Because the user wants to be able to open these directly with a browser,
 * outside the editor (e.g. emailing them to a colleague). A single HTML
 * file with embedded CSS works without a server, without dependencies, and
 * matches what users typically expect from "用户手册" / "部署说明" PDFs.
 *
 * Run with `pnpm docs` after editing USER_MANUAL.md or DEPLOYMENT.md.
 * Output goes to `docs/USER_MANUAL.html` and `docs/DEPLOYMENT.html`.
 */
import { promises as fs } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const projectRoot = join(__dirname, '..')

const targets = [
  { src: 'USER_MANUAL.md', out: 'docs/USER_MANUAL.html', title: 'WSVG 使用手册' },
  { src: 'DEPLOYMENT.md', out: 'docs/DEPLOYMENT.html', title: 'WSVG 安装部署说明' },
]

await fs.mkdir(join(projectRoot, 'docs'), { recursive: true })

for (const t of targets) {
  const srcPath = join(projectRoot, t.src)
  const outPath = join(projectRoot, t.out)
  const raw = await fs.readFile(srcPath, 'utf-8')
  const html = renderMarkdown(raw, t.title)
  await fs.writeFile(outPath, html, 'utf-8')
  console.log(`[docs] ${t.src}  →  ${t.out}  (${(html.length / 1024).toFixed(1)} KB)`)
}

/**
 * Render the markdown blob to a self-contained HTML page. We intentionally
 * avoid a full Markdown library — the source files are authored in-house,
 * so a narrow regex-based renderer (headings / lists / code / tables /
 * bold / italic / links / blockquotes) covers everything we use without
 * pulling in a 100 KB dependency.
 */
function renderMarkdown(md, title) {
  const esc = (s) =>
    s.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]))

  const lines = md.split(/\r?\n/)
  const out = []
  let inCode = false
  let inTable = false
  let tableHeader = false
  let listType = null
  let paragraph = []

  function flushParagraph() {
    if (paragraph.length === 0) return
    out.push(`<p>${inline(paragraph.join(' '))}</p>`)
    paragraph = []
  }
  function closeList() {
    if (listType) {
      out.push(`</${listType}>`)
      listType = null
    }
  }
  function closeTable() {
    if (inTable) {
      out.push('</tbody></table>')
      inTable = false
      tableHeader = false
    }
  }
  function inline(s) {
    let r = esc(s)
    r = r.replace(/`([^`]+)`/g, '<code>$1</code>')
    r = r.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    r = r.replace(/\*([^*]+)\*/g, '<em>$1</em>')
    r = r.replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>',
    )
    return r
  }

  for (const line of lines) {
    if (line.startsWith('```')) {
      flushParagraph()
      closeList()
      closeTable()
      if (inCode) {
        out.push('</code></pre>')
        inCode = false
      } else {
        out.push('<pre><code>')
        inCode = true
      }
      continue
    }
    if (inCode) {
      out.push(esc(line))
      continue
    }
    if (/^\s*$/.test(line)) {
      flushParagraph()
      closeList()
      closeTable()
      continue
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      flushParagraph()
      closeList()
      closeTable()
      const level = heading[1].length
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      flushParagraph()
      closeList()
      closeTable()
      out.push(`<blockquote>${inline(line.replace(/^\s*>\s?/, ''))}</blockquote>`)
      continue
    }
    const ulItem = line.match(/^[-*]\s+(.+)$/)
    if (ulItem) {
      flushParagraph()
      closeTable()
      if (listType !== 'ul') {
        closeList()
        out.push('<ul>')
        listType = 'ul'
      }
      out.push(`<li>${inline(ulItem[1])}</li>`)
      continue
    }
    const olItem = line.match(/^\d+\.\s+(.+)$/)
    if (olItem) {
      flushParagraph()
      closeTable()
      if (listType !== 'ol') {
        closeList()
        out.push('<ol>')
        listType = 'ol'
      }
      out.push(`<li>${inline(olItem[1])}</li>`)
      continue
    }
    if (/^\|/.test(line)) {
      flushParagraph()
      closeList()
      const cells = line
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim())
      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        tableHeader = false
        out.push('</thead><tbody>')
        continue
      }
      if (!inTable) {
        out.push('<table><thead>')
        inTable = true
        tableHeader = true
      }
      const tag = tableHeader ? 'th' : 'td'
      out.push(
        '<tr>' + cells.map((c) => `<${tag}>${inline(c)}</${tag}>`).join('') + '</tr>',
      )
      continue
    }
    paragraph.push(line)
  }
  flushParagraph()
  closeList()
  closeTable()
  if (inCode) out.push('</code></pre>')

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <style>
    :root {
      --accent: #409eff;
      --text: #222;
      --muted: #6a7480;
      --border: #e1e1e1;
      --code-bg: #f3f3f3;
      --quote-bg: #f7faff;
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC',
                   'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
      max-width: 880px;
      margin: 32px auto;
      padding: 0 32px 80px;
      color: var(--text);
      line-height: 1.75;
      font-size: 15px;
      background: #ffffff;
    }
    h1 {
      font-size: 30px;
      border-bottom: 2px solid var(--accent);
      padding-bottom: 10px;
      margin-top: 0;
    }
    h2 { font-size: 22px; margin-top: 36px; padding-top: 4px; }
    h3 { font-size: 18px; margin-top: 26px; }
    h4 { font-size: 16px; margin-top: 20px; color: #34495e; }
    p  { margin: 10px 0; }
    code {
      background: var(--code-bg);
      padding: 1px 6px;
      border-radius: 3px;
      font-family: 'Consolas', 'Menlo', 'Cascadia Code', monospace;
      font-size: 13px;
    }
    pre {
      background: #f7f7f7;
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 14px 16px;
      overflow-x: auto;
      line-height: 1.55;
      font-size: 13px;
    }
    pre code { background: transparent; padding: 0; }
    table {
      border-collapse: collapse;
      margin: 14px 0;
      max-width: 100%;
      font-size: 14px;
    }
    th, td {
      border: 1px solid #ddd;
      padding: 8px 14px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #f0f7ff; font-weight: 600; }
    tbody tr:nth-child(2n) td { background: #fafbfc; }
    blockquote {
      border-left: 4px solid var(--accent);
      background: var(--quote-bg);
      margin: 14px 0;
      padding: 10px 18px;
      color: #34495e;
      border-radius: 0 4px 4px 0;
    }
    ul, ol { padding-left: 28px; margin: 8px 0 12px; }
    li { margin: 4px 0; }
    a { color: #1976d2; text-decoration: none; }
    a:hover { text-decoration: underline; }
    strong { color: #1a2530; }
    hr {
      border: none;
      border-top: 1px solid var(--border);
      margin: 32px 0;
    }
    /* Print stylesheet: tidy margins, hide nothing — everything is content. */
    @media print {
      body { max-width: none; margin: 0; padding: 16mm 18mm; font-size: 12pt; }
      h1 { font-size: 22pt; }
      h2 { font-size: 16pt; }
      h3 { font-size: 13pt; }
      pre, blockquote { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
${out.join('\n')}
</body>
</html>
`
}
