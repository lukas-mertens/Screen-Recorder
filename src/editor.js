const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const image = new Image();
const shapes = [];
let tool = 'Arrow';
let current;
const caption = document.querySelector('#caption');
const site = document.querySelector('#site');
if (location.hash) site.textContent = 'Capture failed. Try an ordinary website.';
for (const button of document.querySelectorAll('[data-tool]')) {
  button.onclick = () => {
    document.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', false);
    button.setAttribute('aria-pressed', true);
    tool = button.dataset.tool;
    caption.hidden = tool !== 'Text';
    if (!caption.hidden) caption.focus();
  };
}

function draw() {
  ctx.drawImage(image, 0, 0);
  const scale = canvas.width / canvas.clientWidth;
  ctx.lineWidth = 4 * scale;
  ctx.font = 'bold ' + 22 * scale + 'px system-ui';
  ctx.lineCap = 'round';
  for (const shape of shapes) {
    ctx.strokeStyle = ctx.fillStyle = shape.color;
    const [x,y] = shape.points[0];
    const [a,b] = shape.points.at(-1);
    if (shape.tool === 'Text') ctx.fillText(shape.text, x, y);
    else if (shape.tool === 'Box') ctx.strokeRect(x,y,a-x,b-y);
    else {
      ctx.beginPath();
      ctx.moveTo(x,y);
      for (const point of shape.points) ctx.lineTo(...point);
      if (shape.tool === 'Arrow') {
        const angle = Math.atan2(b-y,a-x);
        for (const delta of [-0.5,0.5]) {
          ctx.moveTo(a,b);
          ctx.lineTo(a-18*scale*Math.cos(angle+delta), b-18*scale*Math.sin(angle+delta));
        }
      }
      ctx.stroke();
    }
  }
}
function point(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX-rect.left)*canvas.width/rect.width, (event.clientY-rect.top)*canvas.height/rect.height];
}
canvas.onpointerdown = event => {
  if (!image.complete || event.button || (tool === 'Text' && !caption.value)) return;
  canvas.setPointerCapture(event.pointerId);
  current = { tool, color: document.querySelector('#ink').value, points:[point(event)], text:caption.value };
  shapes.push(current);
  draw();
};
canvas.onpointermove = event => {
  if (!current) return;
  if (current.tool !== 'Pen') current.points.length = 1;
  current.points.push(point(event));
  draw();
};
canvas.onpointerup = event => {
  canvas.onpointermove(event);
  current = null;
};
canvas.onpointercancel = () => { current = null; };
document.querySelector('#undo').onclick = () => { shapes.pop(); draw(); };
function png() { return new Promise(resolve => canvas.toBlob(resolve)); }
async function loadShot(data, source) {
  image.src = data;
  await image.decode();
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.hidden = false;
  site.textContent = source.host;
  draw();
  const save = document.querySelector('#save');
  const send = document.querySelector('#send');
  save.disabled = send.disabled = false;
  save.onclick = async () => downloadBlob(await png(), 'screen-' + fileTimestamp(new Date()) + '.png');
  send.onclick = () => openReport(source, png);
}
