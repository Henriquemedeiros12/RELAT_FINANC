// --- helpers ---
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => el.querySelectorAll(s);
const fmt = v => {
  if (v === null || v === undefined) return 'R$ 0,00';
  return (
    'R$ ' +
    Number(v).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
};

// --- Categorias Organizadas ---
const CATEGORIAS = {
  fixed: [
    'Aluguel', 'Alimentação', 'Condomínio', 'Energia', 'Água', 'Internet', 
    'Plano de Saúde', 'Transporte', 'Educação', 'Financiamento'
  ],
  variable: [
    'Alimentação', 'Lazer', 'Compras', 'Restaurante', 'Viagem',
    'Presentes', 'Cuidados Pessoais', 'Emergências', 'Transporte', 'Outros'
  ],
  income: [
    'Salário', 'Freelance', 'Investimentos', 'Bônus', 'Vendas',
    'Aluguel Recebido', 'Outras Receitas'
  ]
};

// --- estrutura inicial vazia ---
const sample = {
  salaryBruto: 0,
  discounts: 0,
  accounts: [],
  transactions: [],
  goals: [],
};

function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// --- storage ---
const STORAGE_KEY = 'finance_organized_v4';
let state = load() || sample;

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// --- DOM elements ---
const salarioBrutoDisplay = $('#salarioBrutoDisplay');
const descontosDisplay = $('#descontosDisplay');
const liquidoDisplay = $('#liquidoDisplay');
const txList = $('#txList');
const accountsList = $('#accountsList');
const accountSelect = $('#accountSelect');
const goalsList = $('#goalsList');
const goalSelect = $('#goalSelect');

// elementos de edição
const salarioBrutoInput = $('#salarioBrutoInput');
const descontosInput = $('#descontosInput');
const editSalarioBtn = $('#editSalarioBtn');
const editDescontosBtn = $('#editDescontosBtn');
const saveSalarioBtn = $('#saveSalarioBtn');
const saveDescontosBtn = $('#saveDescontosBtn');

// elementos do formulário
const categoryTypeSelect = $('#categoryType');
const categorySelect = $('#categorySelect');

// elementos do resumo
const fixedExpensesTotal = $('#fixedExpensesTotal');
const variableExpensesTotal = $('#variableExpensesTotal');
const totalExpenses = $('#totalExpenses');
const availableBalance = $('#availableBalance');

// charts
const expenseTypeCtx = document.getElementById('expenseTypeChart').getContext('2d');
const categoryCtx = document.getElementById('categoryChart').getContext('2d');
let expenseTypeChart, categoryChart;

// --- render ---
function renderSummary() {
  const salarioLiquido = state.salaryBruto - state.discounts;
  
  salarioBrutoDisplay.textContent = fmt(state.salaryBruto);
  descontosDisplay.textContent = fmt(state.discounts);
  liquidoDisplay.textContent = fmt(salarioLiquido);
  
  // Atualizar os valores dos inputs quando em modo de edição
  salarioBrutoInput.value = state.salaryBruto;
  descontosInput.value = state.discounts;
}

function calcularTotalDespesas() {
  const despesas = state.transactions.filter(t => t.type === 'expense');
  return despesas.reduce((total, t) => total + Number(t.value), 0);
}

function renderExpenseSummary() {
  const despesasFixas = state.transactions
    .filter(t => t.type === 'expense' && t.categoryType === 'fixed')
    .reduce((total, t) => total + Number(t.value), 0);
    
  const despesasVariaveis = state.transactions
    .filter(t => t.type === 'expense' && t.categoryType === 'variable')
    .reduce((total, t) => total + Number(t.value), 0);
    
  const totalDespesas = despesasFixas + despesasVariaveis;
  
  // Calcular saldo disponível (saldo da conta salário)
  const contaSalario = state.accounts.find(a => a.name === 'Conta Salário');
  const saldoDisponivel = contaSalario ? contaSalario.balance : 0;
  
  fixedExpensesTotal.textContent = fmt(despesasFixas);
  variableExpensesTotal.textContent = fmt(despesasVariaveis);
  totalExpenses.textContent = fmt(totalDespesas);
  availableBalance.textContent = fmt(saldoDisponivel);
}

function renderAccounts() {
  accountsList.innerHTML = '';
  accountSelect.innerHTML = '';
  state.accounts.forEach(a => {
    const div = document.createElement('div');
    div.className = 'account';
    div.innerHTML = `
      <div style="width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#123, #345);display:flex;align-items:center;justify-content:center;font-weight:700">${a.name[0]}</div>
      <div style="flex:1">
        <div style="font-weight:700">${a.name}</div>
        <div class="muted small">Saldo: ${fmt(a.balance)}</div>
      </div>
      <div class="account-actions">
        <button class="account-action-btn edit" onclick="editAccount(${a.id})" title="Editar conta">
          <i class='bx bx-edit-alt'></i>
        </button>
        <button class="account-action-btn delete" onclick="deleteAccount(${a.id})" title="Excluir conta">
          <i class='bx bx-trash'></i>
        </button>
      </div>
    `;
    accountsList.appendChild(div);

    const opt = document.createElement('option');
    opt.value = a.id;
    opt.textContent = a.name;
    accountSelect.appendChild(opt);
  });
}

function renderTransactions() {
  txList.innerHTML = '';
  
  // Ordenar por data (mais antiga primeiro - que vai vencer primeiro)
  const sorted = [...state.transactions].sort(
    (a, b) => new Date(a.date) - new Date(b.date)
  );
  
  sorted.forEach(t => {
    const acc = state.accounts.find(a => a.id === t.accountId) || { name: '-' };
    const div = document.createElement('div');
    div.className = `tx ${t.categoryType || 'variable'}`;
    div.innerHTML = `
      <div class="tx-content">
        <div class="logo">${acc.name[0] || '?'}</div>
        <div class="tx-info">
          <div style="font-weight:700">${t.category}</div>
          <div class="muted small">${t.description || ''} • ${acc.name}</div>
          <div class="muted small" style="margin-top:2px;">
            ${formatDate(t.date)} • 
            ${t.categoryType === 'fixed' ? '🔒 Fixa' : 
              t.categoryType === 'variable' ? '🔄 Variável' : 
              '💰 Receita'}
          </div>
        </div>
      </div>
      <div class="tx-actions">
        <div class="amount ${t.type === 'expense' ? 'danger' : ''}">
          ${t.type === 'expense' ? '- ' : '+'}${fmt(t.value)}
        </div>
        <button class="tx-action-btn edit" onclick="editTransaction(${t.id})" title="Editar transação">
          <i class='bx bx-edit-alt'></i>
        </button>
        <button class="tx-action-btn delete" onclick="deleteTransaction(${t.id})" title="Excluir transação">
          <i class='bx bx-trash'></i>
        </button>
      </div>
    `;
    txList.appendChild(div);
  });
}

function renderGoals() {
  goalsList.innerHTML = '';
  goalSelect.innerHTML = '<option value="">Selecione a meta</option>';
  
  state.goals.forEach(g => {
    const totalDeposited = g.deposits ? g.deposits.reduce((sum, d) => sum + d.amount, 0) : 0;
    const per = Math.min(100, Math.round((totalDeposited / g.target) * 100));
    
    const div = document.createElement('div');
    div.className = 'card goal-item';
    div.style.marginBottom = '12px';
    div.innerHTML = `
      <div class="goal-header">
        <div style="flex:1">
          <b>${g.title}</b>
          <div class="goal-meta">
            Criada em: ${formatDate(g.createdAt)} • 
            Meta: ${fmt(g.target)} • 
            Progresso: ${fmt(totalDeposited)}
          </div>
          ${calculateTimeInfo(g)}
        </div>
        <div style="text-align:right">
          <div style="font-weight:700">${fmt(totalDeposited)}</div>
          <div class="muted small">${per}%</div>
          <div class="goal-actions" style="margin-top:4px">
            <button class="goal-action-btn delete" onclick="deleteGoal(${g.id})" title="Excluir meta">
              <i class='bx bx-trash'></i>
            </button>
          </div>
        </div>
      </div>
      
      <div class="goal-progress">
        <div class="progress-bar">
          <div class="progress-fill" style="width: ${per}%"></div>
        </div>
      </div>
      
      <div class="deposits-list">
        <div class="muted small" style="margin-bottom:4px;">Histórico de depósitos:</div>
        ${renderDepositsList(g.deposits || [])}
      </div>
    `;
    goalsList.appendChild(div);

    // Adicionar ao select de metas
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.title} (${fmt(totalDeposited)} / ${fmt(g.target)})`;
    goalSelect.appendChild(opt);
  });
}

function renderDepositsList(deposits) {
  if (!deposits || deposits.length === 0) {
    return '<div class="empty-deposits">Nenhum depósito realizado</div>';
  }
  
  // Ordenar por data (mais recente primeiro)
  const sorted = [...deposits].sort((a, b) => new Date(b.date) - new Date(a.date));
  
  return sorted.map(deposit => `
    <div class="deposit-item">
      <div>
        <span class="deposit-date">${formatDate(deposit.date)}</span>
      </div>
      <div class="deposit-amount">+ ${fmt(deposit.amount)}</div>
    </div>
  `).join('');
}

function calculateTimeInfo(goal) {
  if (!goal.deposits || goal.deposits.length === 0) {
    return '<div class="time-info">⏱️ Meta criada há ' + calculateDaysAgo(goal.createdAt) + '</div>';
  }
  
  const firstDeposit = goal.deposits.reduce((earliest, deposit) => {
    return (!earliest || new Date(deposit.date) < new Date(earliest.date)) ? deposit : earliest;
  }, null);
  
  const lastDeposit = goal.deposits.reduce((latest, deposit) => {
    return (!latest || new Date(deposit.date) > new Date(latest.date)) ? deposit : latest;
  }, null);
  
  const totalDays = Math.ceil((new Date(lastDeposit.date) - new Date(firstDeposit.date)) / (1000 * 60 * 60 * 24));
  const totalDeposited = goal.deposits.reduce((sum, d) => sum + d.amount, 0);
  const averagePerDay = totalDeposited / Math.max(totalDays, 1);
  const remaining = goal.target - totalDeposited;
  const estimatedDaysLeft = averagePerDay > 0 ? Math.ceil(remaining / averagePerDay) : 0;
  
  return `
    <div class="time-info">
      ⏱️ ${totalDays} dias de contribuição • 
      Média: ${fmt(averagePerDay)}/dia • 
      Previsão: ${estimatedDaysLeft} dias restantes
    </div>
  `;
}

function calculateDaysAgo(dateString) {
  const days = Math.ceil((new Date() - new Date(dateString)) / (1000 * 60 * 60 * 24));
  return days === 1 ? '1 dia' : `${days} dias`;
}

function formatDate(dateString) {
  // Solução definitiva para o problema do fuso horário
  const [year, month, day] = dateString.split('-');
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('pt-BR');
}

function updateCategoryOptions() {
  const type = categoryTypeSelect.value;
  categorySelect.innerHTML = '';
  
  CATEGORIAS[type].forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    categorySelect.appendChild(opt);
  });
}

// --- charts ---
function rebuildCharts() {
  // Gráfico de Despesas Fixas vs Variáveis
  const despesasFixas = state.transactions
    .filter(t => t.type === 'expense' && t.categoryType === 'fixed')
    .reduce((total, t) => total + Number(t.value), 0);
    
  const despesasVariaveis = state.transactions
    .filter(t => t.type === 'expense' && t.categoryType === 'variable')
    .reduce((total, t) => total + Number(t.value), 0);
  
  if (expenseTypeChart) expenseTypeChart.destroy();
  expenseTypeChart = new Chart(expenseTypeCtx, {
    type: 'doughnut',
    data: {
      labels: ['Despesas Fixas', 'Despesas Variáveis'],
      datasets: [{
        data: [despesasFixas, despesasVariaveis],
        backgroundColor: ['#fbbf24', '#fb7185']
      }]
    },
    options: {
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: function(context) {
              return `${context.label}: ${fmt(context.raw)}`;
            }
          }
        }
      }
    }
  });

  // Gráfico de Despesas por Categoria
  const expensesByCategory = {};
  state.transactions
    .filter(t => t.type === 'expense')
    .forEach(t => {
      expensesByCategory[t.category] = (expensesByCategory[t.category] || 0) + Number(t.value);
    });
  
  const categories = Object.keys(expensesByCategory);
  const values = Object.values(expensesByCategory);
  
  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(categoryCtx, {
    type: 'bar',
    data: {
      labels: categories,
      datasets: [{
        data: values,
        backgroundColor: '#7db9ff'
      }]
    },
    options: {
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function(context) {
              return `${fmt(context.raw)}`;
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true
        }
      }
    }
  });
}

// --- FUNÇÕES DE EDIÇÃO E EXCLUSÃO ---
function editAccount(accountId) {
  const account = state.accounts.find(a => a.id === accountId);
  if (!account) return;

  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal">
      <h3>Editar Conta</h3>
      <form id="editAccountForm">
        <input type="text" name="name" value="${account.name}" required />
        <input type="number" name="balance" value="${account.balance}" step="0.01" required />
        <div class="modal-actions">
          <button type="button" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
          <button type="submit">Salvar</button>
        </div>
      </form>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  $('#editAccountForm').addEventListener('submit', function(e) {
    e.preventDefault();
    const formData = new FormData(this);
    
    account.name = formData.get('name');
    account.balance = Number(formData.get('balance'));
    
    save();
    rerender();
    modal.remove();
  });
}

function deleteAccount(accountId) {
  if (confirm('Tem certeza que deseja excluir esta conta? Todas as transações associadas serão removidas.')) {
    // Remove transações associadas a esta conta
    state.transactions = state.transactions.filter(t => t.accountId !== accountId);
    // Remove a conta
    state.accounts = state.accounts.filter(a => a.id !== accountId);
    
    save();
    rerender();
  }
}

function editTransaction(transactionId) {
  const transaction = state.transactions.find(t => t.id === transactionId);
  if (!transaction) return;

  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal">
      <h3>Editar Transação</h3>
      <form id="editTransactionForm">
        <input type="date" name="date" value="${transaction.date}" required />
        <select name="type">
          <option value="expense" ${transaction.type === 'expense' ? 'selected' : ''}>Despesa</option>
          <option value="income" ${transaction.type === 'income' ? 'selected' : ''}>Receita</option>
        </select>
        <select name="categoryType" id="editCategoryType">
          <option value="fixed" ${transaction.categoryType === 'fixed' ? 'selected' : ''}>Despesa Fixa</option>
          <option value="variable" ${transaction.categoryType === 'variable' ? 'selected' : ''}>Despesa Variável</option>
          <option value="income" ${transaction.categoryType === 'income' ? 'selected' : ''}>Receita</option>
        </select>
        <select name="category" id="editCategorySelect" required>
          <!-- Preenchido via JavaScript -->
        </select>
        <input type="number" name="value" value="${transaction.value}" step="0.01" required />
        <select name="accountId" id="editAccountSelect">
          <!-- Preenchido via JavaScript -->
        </select>
        <input type="text" name="description" value="${transaction.description || ''}" placeholder="Descrição" />
        <div class="modal-actions">
          <button type="button" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
          <button type="submit">Salvar</button>
        </div>
      </form>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Preencher categorias
  const categoryTypeSelect = $('#editCategoryType');
  const categorySelect = $('#editCategorySelect');
  const accountSelect = $('#editAccountSelect');
  
  // Preencher contas
  state.accounts.forEach(acc => {
    const opt = document.createElement('option');
    opt.value = acc.id;
    opt.textContent = acc.name;
    opt.selected = acc.id === transaction.accountId;
    accountSelect.appendChild(opt);
  });
  
  function updateEditCategories() {
    const type = categoryTypeSelect.value;
    categorySelect.innerHTML = '';
    
    CATEGORIAS[type].forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      opt.selected = cat === transaction.category;
      categorySelect.appendChild(opt);
    });
  }
  
  categoryTypeSelect.addEventListener('change', updateEditCategories);
  updateEditCategories(); // Preencher inicial
  
  $('#editTransactionForm').addEventListener('submit', function(e) {
    e.preventDefault();
    const formData = new FormData(this);
    
    // Reverter saldo da conta antiga
    const oldAccount = state.accounts.find(a => a.id === transaction.accountId);
    if (oldAccount) {
      oldAccount.balance += transaction.type === 'expense' ? transaction.value : -transaction.value;
    }
    
    // Atualizar transação
    transaction.date = formData.get('date');
    transaction.type = formData.get('type');
    transaction.categoryType = formData.get('categoryType');
    transaction.category = formData.get('category');
    transaction.value = Number(formData.get('value'));
    transaction.accountId = Number(formData.get('accountId'));
    transaction.description = formData.get('description');
    
    // Aplicar novo saldo
    const newAccount = state.accounts.find(a => a.id === transaction.accountId);
    if (newAccount) {
      newAccount.balance += transaction.type === 'expense' ? -transaction.value : transaction.value;
    }
    
    save();
    rerender();
    modal.remove();
  });
}

function deleteTransaction(transactionId) {
  if (confirm('Tem certeza que deseja excluir esta transação?')) {
    const transaction = state.transactions.find(t => t.id === transactionId);
    if (transaction) {
      // Reverter saldo da conta
      const account = state.accounts.find(a => a.id === transaction.accountId);
      if (account) {
        account.balance += transaction.type === 'expense' ? transaction.value : -transaction.value;
      }
      
      // Remover transação
      state.transactions = state.transactions.filter(t => t.id !== transactionId);
      
      save();
      rerender();
    }
  }
}

// --- eventos de edição ---
editSalarioBtn.addEventListener('click', () => {
  salarioBrutoDisplay.style.display = 'none';
  salarioBrutoInput.style.display = 'inline-block';
  editSalarioBtn.style.display = 'none';
  saveSalarioBtn.style.display = 'inline-block';
  salarioBrutoInput.focus();
});

saveSalarioBtn.addEventListener('click', () => {
  state.salaryBruto = Number(salarioBrutoInput.value) || 0;
  salarioBrutoDisplay.style.display = 'inline-block';
  salarioBrutoInput.style.display = 'none';
  editSalarioBtn.style.display = 'inline-block';
  saveSalarioBtn.style.display = 'none';
  save();
  rerender();
});

editDescontosBtn.addEventListener('click', () => {
  descontosDisplay.style.display = 'none';
  descontosInput.style.display = 'inline-block';
  editDescontosBtn.style.display = 'none';
  saveDescontosBtn.style.display = 'inline-block';
  descontosInput.focus();
});

saveDescontosBtn.addEventListener('click', () => {
  state.discounts = Number(descontosInput.value) || 0;
  descontosDisplay.style.display = 'inline-block';
  descontosInput.style.display = 'none';
  editDescontosBtn.style.display = 'inline-block';
  saveDescontosBtn.style.display = 'none';
  save();
  rerender();
});

// Permitir salvar com Enter nos inputs
salarioBrutoInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    saveSalarioBtn.click();
  }
});

descontosInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    saveDescontosBtn.click();
  }
});

// --- events/forms ---
$('#txForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const tx = {
    id: Date.now(),
    date: f.get('date'),
    type: f.get('type'),
    categoryType: f.get('categoryType'),
    category: f.get('category'),
    value: Number(f.get('value')),
    accountId: Number(f.get('accountId')),
    description: f.get('description'),
  };
  state.transactions.push(tx);
  const acc = state.accounts.find(a => a.id === tx.accountId);
  if (acc) acc.balance += tx.type === 'expense' ? -tx.value : tx.value;
  save();
  rerender();
  e.target.reset();
});

$('#accountForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const acc = {
    id: Date.now(),
    name: f.get('name'),
    balance: Number(f.get('balance')),
  };
  state.accounts.push(acc);
  save();
  rerender();
  e.target.reset();
});

$('#goalForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const g = {
    id: Date.now(),
    title: f.get('title'),
    target: Number(f.get('target')),
    progress: 0,
    createdAt: new Date().toISOString().split('T')[0],
    deposits: []
  };
  state.goals.push(g);
  save();
  rerender();
  e.target.reset();
});

$('#addToGoalForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const goalId = Number(f.get('goalId'));
  const amount = Number(f.get('amount'));
  const depositDate = f.get('depositDate');
  
  const goal = state.goals.find(g => g.id === goalId);
  if (goal) {
    if (!goal.deposits) goal.deposits = [];
    
    goal.deposits.push({
      amount: amount,
      date: depositDate,
      addedAt: new Date().toISOString()
    });
    
    goal.progress += amount;
    save();
    rerender();
  }
  
  e.target.reset();
});

categoryTypeSelect.addEventListener('change', updateCategoryOptions);

$('#resetBtn').addEventListener('click', () => {
  if (confirm('Deseja realmente limpar todos os dados e começar do zero?')) {
    localStorage.removeItem(STORAGE_KEY);
    state = JSON.parse(JSON.stringify(sample));
    save();
    rerender();
  }
});

// --- tema claro/escuro SIMPLIFICADO ---
function toggleTheme() {
  const html = document.documentElement;
  const themeBtn = $('#toggleTheme');
  
  if (html.getAttribute('data-theme') === 'light') {
    // Mudar para dark
    html.setAttribute('data-theme', 'dark');
    themeBtn.innerHTML = '<i class=\'bx bx-sun\'></i>';
    themeBtn.title = 'Modo escuro';
    localStorage.setItem('finance_theme', 'dark');
  } else {
    // Mudar para light
    html.setAttribute('data-theme', 'light');
    themeBtn.innerHTML = '<i class=\'bx bx-moon\'></i>';
    themeBtn.title = 'Modo claro';
    localStorage.setItem('finance_theme', 'light');
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem('finance_theme');
  const themeBtn = $('#toggleTheme');
  
  if (savedTheme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
    themeBtn.innerHTML = '<i class=\'bx bx-moon\'></i>';
    themeBtn.title = 'Modo claro';
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    themeBtn.innerHTML = '<i class=\'bx bx-sun\'></i>';
    themeBtn.title = 'Modo escuro';
  }
}

// --- eventos do tema ---
$('#toggleTheme').addEventListener('click', toggleTheme);


// --- função para excluir meta ---
function deleteGoal(goalId) {
  if (confirm('Tem certeza que deseja excluir esta meta? Todos os depósitos serão perdidos.')) {
    state.goals = state.goals.filter(g => g.id !== goalId);
    save();
    rerender();
  }
}

function rerender() {
  renderSummary();
  renderExpenseSummary();
  renderAccounts();
  renderTransactions();
  renderGoals();
  rebuildCharts();
}

// --- initial ---
if (!load()) save();
updateCategoryOptions();
rerender();