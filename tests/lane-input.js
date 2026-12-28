// Two distinct bearings. Look for each actual down confirmation before
// changing the aim. Don't infer a hit from an animation or elapsed time.
export async function confirmPost(page,count) {
  await page.waitForFunction(n=>new RegExp('击倒守卫\\s*×\\s*'+n)
    .test(document.getElementById('message').textContent),count,{timeout:5200})
}

export async function clearLane(page) {
  const shoot=async n=>{
    await page.keyboard.down('Space')
    try { await confirmPost(page,n) }
    finally { await page.keyboard.up('Space') }
  }
  await shoot(1)
  await page.mouse.move(450,245)
  await page.mouse.down({button:'right'})
  try {
    await page.mouse.move(415,245,{steps:4})
    await page.waitForTimeout(270) // Let the sight settle between bursts.
    await shoot(2)
    await page.mouse.move(450,245,{steps:4})
  } finally { await page.mouse.up({button:'right'}) }
}
