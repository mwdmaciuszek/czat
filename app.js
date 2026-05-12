const DEFAULT_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/18EPLvuPWWCIyKIeohrH6ZMZtvKWAu_a6E_eWDEdQnt4/edit?usp=sharing';

const FORMULAS_KEY = 'perfume_formulas_v1';
const TESTS_KEY = 'perfume_tests_v1';

const state = { materials: [], formulas: [], tests: [] };

const el = {
  sheetUrl: document.getElementById('sheetUrl'),
  loadSheetBtn: document.getElementById('loadSheetBtn'),
  materialsInfo: document.getElementById('materialsInfo'),
  ingredientsList: document.getElementById('ingredientsList'),
  ingredientTemplate: document.getElementById('ingredientTemplate'),
  addIngredientBtn: document.getElementById('addIngredientBtn'),
  totalAmount: document.getElementById('totalAmount'),
  formulaForm: document.getElementById('formulaForm'),
  formulaCards: document.getElementById('formulaCards'),
  testForm: document.getElementById('testForm'),
  testFormula: document.getElementById('testFormula'),
  testCards: document.getElementById('testCards'),
};

function parseSheetId(url) {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match?.[1] || null;
}

async function loadMaterialsFromGoogleSheet(url) {
  const sheetId = parseSheetId(url);
  if (!sheetId) throw new Error('Nieprawidłowy URL arkusza.');
  const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  const text = await fetch(csvUrl).then((r) => r.text());
  const rows = text
    .split(/\r?\n/)
    .map((r) => r.split(',').map((x) => x.replace(/^"|"$/g, '').trim()))
    .filter((r) => r.some(Boolean));
  const [header, ...data] = rows;

  const nameIdx = header.findIndex((h) => /materiał|material|name/i.test(h));
  const codeIdx = header.findIndex((h) => /nr|numer|code|id/i.test(h));
  if (nameIdx < 0 || codeIdx < 0) throw new Error('Brak kolumn z nazwą i numerem materiału.');

  state.materials = data
    .map((row) => ({ name: row[nameIdx], code: row[codeIdx] }))
    .filter((m) => m.name && m.code);

  if (!state.materials.length) throw new Error('Nie znaleziono materiałów w arkuszu.');
  el.materialsInfo.textContent = `Wczytano ${state.materials.length} materiałów.`;
  renderIngredientSelects();
}

function addIngredientRow() {
  const row = el.ingredientTemplate.content.firstElementChild.cloneNode(true);
  const select = row.querySelector('.ing-material');
  const codeInput = row.querySelector('.ing-code');
  const amountInput = row.querySelector('.ing-amount');

  select.addEventListener('change', () => {
    const found = state.materials.find((m) => m.name === select.value);
    codeInput.value = found?.code || '';
  });
  amountInput.addEventListener('input', calcTotal);
  row.querySelector('.remove-ingredient').addEventListener('click', () => {
    row.remove();
    calcTotal();
  });

  el.ingredientsList.appendChild(row);
  fillSelect(select);
  select.dispatchEvent(new Event('change'));
}

function fillSelect(select) {
  select.innerHTML = state.materials
    .map((m) => `<option value="${m.name}">${m.name}</option>`)
    .join('');
}

function renderIngredientSelects() {
  document.querySelectorAll('.ing-material').forEach(fillSelect);
}

function calcTotal() {
  const sum = [...document.querySelectorAll('.ing-amount')].reduce((acc, input) => {
    return acc + (parseFloat(input.value) || 0);
  }, 0);
  el.totalAmount.textContent = sum.toFixed(2);
}

function saveLocal() {
  localStorage.setItem(FORMULAS_KEY, JSON.stringify(state.formulas));
  localStorage.setItem(TESTS_KEY, JSON.stringify(state.tests));
}

function loadLocal() {
  state.formulas = JSON.parse(localStorage.getItem(FORMULAS_KEY) || '[]');
  state.tests = JSON.parse(localStorage.getItem(TESTS_KEY) || '[]');
}

function renderFormulas() {
  el.formulaCards.innerHTML = state.formulas
    .map((f) => `
      <article class="mini-card">
        <h3>${f.name}</h3>
        <p class="muted">Batch: ${f.batch || '—'} · ${f.createdAt}</p>
        <p>${f.notes || ''}</p>
        <ul>${f.ingredients.map((i) => `<li>${i.material} (${i.code}) — ${i.amount} g</li>`).join('')}</ul>
      </article>
    `)
    .join('');

  el.testFormula.innerHTML = state.formulas
    .map((f) => `<option value="${f.id}">${f.name} (${f.batch || 'bez batch'})</option>`)
    .join('');
}

function renderTests() {
  el.testCards.innerHTML = state.tests
    .map((t) => {
      const formula = state.formulas.find((f) => f.id === t.formulaId);
      return `<article class="mini-card">
        <h3>${formula?.name || 'Usunięta formuła'}</h3>
        <p class="muted">${t.date} · Ocena: ${t.score}/10</p>
        <p><strong>Parametry:</strong> ${t.params || '—'}</p>
        <p>${t.notes}</p>
      </article>`;
    })
    .join('');
}

el.addIngredientBtn.addEventListener('click', addIngredientRow);
el.loadSheetBtn.addEventListener('click', async () => {
  try {
    el.materialsInfo.textContent = 'Wczytywanie…';
    await loadMaterialsFromGoogleSheet(el.sheetUrl.value || DEFAULT_SHEET_URL);
  } catch (e) {
    el.materialsInfo.textContent = `Błąd: ${e.message}`;
  }
});

el.formulaForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const ingredients = [...document.querySelectorAll('.ingredient-row')].map((r) => ({
    material: r.querySelector('.ing-material').value,
    code: r.querySelector('.ing-code').value,
    amount: parseFloat(r.querySelector('.ing-amount').value || '0').toFixed(2),
  }));

  state.formulas.unshift({
    id: crypto.randomUUID(),
    name: document.getElementById('formulaName').value,
    batch: document.getElementById('formulaBatch').value,
    notes: document.getElementById('formulaNotes').value,
    ingredients,
    createdAt: new Date().toLocaleDateString('pl-PL'),
  });
  saveLocal();
  renderFormulas();
  e.target.reset();
  el.ingredientsList.innerHTML = '';
  addIngredientRow();
  calcTotal();
});

el.testForm.addEventListener('submit', (e) => {
  e.preventDefault();
  state.tests.unshift({
    formulaId: el.testFormula.value,
    date: document.getElementById('testDate').value,
    score: document.getElementById('testScore').value,
    params: document.getElementById('testParams').value,
    notes: document.getElementById('testNotes').value,
  });
  saveLocal();
  renderTests();
  e.target.reset();
});

function init() {
  el.sheetUrl.value = DEFAULT_SHEET_URL;
  loadLocal();
  renderFormulas();
  renderTests();
  addIngredientRow();
  document.getElementById('testDate').valueAsDate = new Date();
  el.loadSheetBtn.click();
}

init();
