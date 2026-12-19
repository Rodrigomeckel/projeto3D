// Escapa </body, </head, </html dentro do JS inline para que servidores que injetam
// scripts (Live Server etc.) não quebrem o arquivo. "<\/" é equivalente a "</" em strings/regex JS.
import fs from 'node:fs'
const f = 'dist/index.html'
let h = fs.readFileSync(f, 'utf8')
const i = h.indexOf('<script type="module"')
const j = h.lastIndexOf('</script>')
let js = h.slice(i, j)
const before = (js.match(/<\/(body|head|html)/gi) || []).length
js = js.replace(/<\/(body|head|html)/gi, '<\\/$1')
h = h.slice(0, i) + js + h.slice(j)
fs.writeFileSync(f, h)
console.log('escaped', before)
