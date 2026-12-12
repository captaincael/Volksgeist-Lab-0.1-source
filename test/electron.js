const { _electron: electron } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const out = '/tmp/vgl_export'; fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out);
  const app = await electron.launch({executablePath: require('electron'), args: [path.resolve(__dirname, '..'), '--no-sandbox']});
  await app.evaluate(({dialog}, out) => {
    dialog.showOpenDialog = async (_w, o) => ({canceled: false, filePaths: [o.properties.includes('openDirectory') ? out : out + '/t.vglab']});
    dialog.showSaveDialog = async () => ({canceled: false, filePath: out + '/t.vglab'});
  }, out);
  const w = await app.firstWindow(); const errs = []; w.on('pageerror', e => errs.push(e.message));
  await w.waitForTimeout(1200); await w.evaluate(() => localStorage.clear());
  console.log('title:', await w.title(), '| ideas:', await w.evaluate(() => P.ideas.length));
  await w.setInputFiles('#iconfile', ['/home/claude/focusforge/test/eagle.png']); await w.waitForTimeout(300);
  await w.click('#nav .it:has-text("Revanchist")'); await w.selectOption('.iconbox select', {index: 1});
  await w.keyboard.press('Control+s'); await w.waitForTimeout(500);
  console.log('saved:', fs.existsSync(out + '/t.vglab'), await w.textContent('#docname'));
  await w.click('[data-act=export]'); await w.waitForTimeout(700);
  const j = JSON.parse(fs.readFileSync(out + '/volksgeist.json', 'utf8'));
  console.log('export:', fs.readdirSync(out).join(', '), fs.readdirSync(out + '/icons').join(', '), '| revanchist icon:', j.ideas[0].icon);
  await w.click('#modal .primary'); await w.click('#nav .it:has-text("Hardworking")'); await w.fill('#sheet [data-k=name]', 'Hard Working'); await w.press('#sheet [data-k=name]', 'Tab');
  await w.evaluate(() => { UI.dirty = false; }); await w.click('[data-act=open]'); await w.waitForTimeout(500);
  console.log('reopened spirit name:', await w.evaluate(() => P.spirits[0].name), '| icons:', await w.evaluate(() => P.icons.length));
  await w.screenshot({path: __dirname + '/v5_electron.png'});
  console.log(errs.join('\n') || 'no errors'); await app.close();
})().catch(e => { console.error(e); process.exit(1); });
