// The special low-speed rule requires an incident or congestion, not just
// a low reading on the speedometer. It is an explicit scenario in the UI.
export function followingDistance(scene, size, speed) {
  const large = size === 'large';
  const name = large ? '大型車' : '小型車';
  if (scene === 'queue') return {
    metres: 20, note: '雪隧內各車種仍須保持至少 20 公尺。',
    condition: '限雪隧因壅塞、事故等特殊狀況，降至時速未滿 20 公里或停車時。'
  };
  if (scene === 'tunnel') {
    const metres = large ? 100 : 50;
    return { metres, note: `雪隧正常行駛，${name}至少 ${metres} 公尺。`,
      condition: '雪隧右側相鄰的消防栓箱相隔 50 公尺。車種通行限制與速限依現場管制。' };
  }
  const metres = large ? speed - 20 : speed / 2;
  return { metres, note: `${name}時速 ${speed} ${large ? '− 20' : '÷ 2'}，至少 ${metres} 公尺。`,
    condition: '一般國道正常天候試算，請遵守現場速限。雨霧、夜間或下坡請再增加距離。' };
}

function mount(root) {
  const field = root.querySelector('input');
  const controls = root.querySelector('.gap-inputs');
  const render = () => {
    const scene = controls.querySelector('[data-road][aria-pressed=true]').dataset.road;
    const size = controls.querySelector('[data-size][aria-pressed=true]').dataset.size;
    const speed = field.valueAsNumber;
    const { metres, note, condition } = followingDistance(scene, size, speed);
    root.dataset.scene = scene;
    root.dataset.size = size;
    root.style.setProperty('--gap', metres + '%');
    root.querySelector('.gap-speed').hidden = scene !== 'freeway';
    root.querySelector('.gap-speed b').textContent = speed + ' km/h';
    field.setAttribute('aria-valuetext', '時速 ' + speed + ' 公里');
    root.querySelector('.gap-condition').textContent = condition;
    root.querySelector('.gap-result strong').textContent = metres;
    root.querySelector('[role=status]').textContent = note;
  };
  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const b of button.parentElement.children) b.setAttribute('aria-pressed', String(b === button));
    render();
  });
  field.addEventListener('input', render);
  controls.hidden = false;
  render();
}

if (typeof document !== 'undefined') document.querySelectorAll('.gap-lab').forEach(mount);
