// Use the slider's real keyboard path, including input and change events.
async function setSize(control, percent) {
  await control.focus();
  const current = Number(await control.inputValue());
  const direction = percent < current ? 'ArrowLeft' : 'ArrowRight';
  for (let i = 0; i < Math.abs(percent - current); i++) await control.press(direction);
}
module.exports = {setSize};
