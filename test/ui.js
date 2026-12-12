const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1600,height:950}}); const errs=[];
  p.on('pageerror', e=>errs.push('pageerror: '+e.message)); p.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../renderer/index.html')); await p.waitForTimeout(600);
  await p.evaluate(() => localStorage.clear());
  await p.screenshot({path: __dirname + '/v0_map.png'});
  // open Revanchist sheet
  await p.click('#nav .it:has-text("Revanchist")'); await p.waitForTimeout(200);
  await p.screenshot({path: __dirname + '/v1_sheet.png', fullPage: false});
  // add a prerequisite with a condition
  await p.click('.card h2 button:has-text("+ Prerequisite")');
  const last = p.locator('.card').nth(1).locator('.sub2').last();
  await last.locator('select').last().selectOption('has_value');
  await last.locator('.blk input').first().fill('Paranoid'); await last.locator('.blk input').first().press('Tab');
  // rename a value and check propagation
  await p.click('#nav .it:has-text("Militarist")');
  await p.fill('#sheet [data-k=id]', 'Martial'); await p.press('#sheet [data-k=id]', 'Tab'); await p.waitForTimeout(200);
  const prop = await p.evaluate(() => [P.ideas.find(i => i.id==='idea_revanchist').valuesAdd, P.origins[0].values]);
  console.log('rename propagated:', JSON.stringify(prop));
  // focus tree of Scavenger Doctrine
  await p.click('#nav .it:has-text("Scavenger Doctrine")'); await p.click('#crumb button:has-text("Focus tree")'); await p.waitForTimeout(300);
  await p.click('.fnode >> nth=0'); await p.click('[data-act=add]'); await p.fill('#insp [data-k=fname]', 'Deep Salvage'); await p.press('#insp [data-k=fname]', 'Tab');
  await p.click('#insp .tabs button:has-text("Effects")');
  await p.locator('#insp .addrow select').last().selectOption('add_spirit');
  await p.locator('#insp .blk input').first().fill('spirit_resilient'); await p.locator('#insp .blk input').first().press('Tab');
  await p.screenshot({path: __dirname + '/v2_tree.png'});
  // map again
  await p.click('#nav .mapbtn'); await p.waitForTimeout(200); await p.screenshot({path: __dirname + '/v3_map.png'});
  // spirits sheet
  await p.click('#nav .it:has-text("Hardworking")'); await p.screenshot({path: __dirname + '/v4_spirit.png'});
  // undo twice
  await p.click('#sheet', {position:{x:5,y:5}}); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z');
  const ex = await p.evaluate(() => exportJSON(P));
  fs.writeFileSync(__dirname + '/export.json', JSON.stringify(ex, null, 1));
  const v = await p.evaluate(() => validate(P).map(x => x.lvl + ': ' + x.msg));
  console.log('problems:', v.length, v.slice(0, 6));
  console.log('ideas:', ex.ideas.map(i => i.id + ':' + i.focusTree.focuses.length).join(', '));
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
