const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static('public'));

const DATA = {
  employees: path.join(__dirname, 'data/employees.json'),
  attendance: path.join(__dirname, 'data/attendance.json'),
  settings: path.join(__dirname, 'data/settings.json')
};

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

// Helper: get code from attendance entry (supports old string format and new object format)
function getCode(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry.code || '';
}
function getComment(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return '';
  return entry.comment || '';
}

// --- Employees ---
app.get('/api/employees', (req, res) => res.json(read(DATA.employees)));

app.post('/api/employees', (req, res) => {
  const employees = read(DATA.employees);
  const emp = { id: Date.now().toString(), ...req.body };
  employees.push(emp);
  write(DATA.employees, employees);
  res.json(emp);
});

app.put('/api/employees/:id', (req, res) => {
  const employees = read(DATA.employees);
  const idx = employees.findIndex(e => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  employees[idx] = { ...employees[idx], ...req.body };
  write(DATA.employees, employees);
  res.json(employees[idx]);
});

app.delete('/api/employees/:id', (req, res) => {
  let employees = read(DATA.employees);
  employees = employees.filter(e => e.id !== req.params.id);
  write(DATA.employees, employees);
  res.json({ ok: true });
});

// --- Attendance ---
// Returns data in simplified format for the grid: { empId: { date: code } }
app.get('/api/attendance/:yearMonth', (req, res) => {
  const all = read(DATA.attendance);
  const monthData = all[req.params.yearMonth] || {};
  // Return simplified for grid (just codes)
  const result = {};
  for (const empId of Object.keys(monthData)) {
    result[empId] = {};
    for (const date of Object.keys(monthData[empId])) {
      result[empId][date] = getCode(monthData[empId][date]);
    }
  }
  res.json(result);
});

// Returns full data with comments for reports
app.get('/api/attendance-full/:yearMonth', (req, res) => {
  const all = read(DATA.attendance);
  const monthData = all[req.params.yearMonth] || {};
  const result = {};
  for (const empId of Object.keys(monthData)) {
    result[empId] = {};
    for (const date of Object.keys(monthData[empId])) {
      result[empId][date] = {
        code: getCode(monthData[empId][date]),
        comment: getComment(monthData[empId][date])
      };
    }
  }
  res.json(result);
});

// Batch update
app.post('/api/attendance/batch', (req, res) => {
  const { employeeId, yearMonth, code, startDay, endDay } = req.body;
  const [year, month] = yearMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const from = startDay || 1;
  const to = endDay || daysInMonth;
  const all = read(DATA.attendance);
  if (!all[yearMonth]) all[yearMonth] = {};
  if (!all[yearMonth][employeeId]) all[yearMonth][employeeId] = {};
  for (let d = from; d <= to; d++) {
    const dateStr = `${yearMonth}-${String(d).padStart(2, '0')}`;
    if (code === '') {
      delete all[yearMonth][employeeId][dateStr];
    } else {
      all[yearMonth][employeeId][dateStr] = { code, comment: '' };
    }
  }
  write(DATA.attendance, all);
  res.json({ ok: true, filled: to - from + 1 });
});

// Single cell update
app.post('/api/attendance', (req, res) => {
  const { employeeId, date, code, comment } = req.body;

  // Block updates for inactive periods
  const employees = read(DATA.employees);
  const emp = employees.find(e => e.id === employeeId);
  if (emp && emp.status === 'Resigned' && emp.resignDate && date > emp.resignDate) {
    return res.status(403).json({ error: 'Cannot update attendance after resignation date' });
  }
  if (emp && emp.doj && date < emp.doj) {
    return res.status(403).json({ error: 'Cannot update attendance before joining date' });
  }

  const yearMonth = date.slice(0, 7);
  const all = read(DATA.attendance);
  if (!all[yearMonth]) all[yearMonth] = {};
  if (!all[yearMonth][employeeId]) all[yearMonth][employeeId] = {};
  if (code === '') {
    delete all[yearMonth][employeeId][date];
  } else {
    all[yearMonth][employeeId][date] = { code, comment: comment || '' };
  }
  write(DATA.attendance, all);
  res.json({ ok: true });
});

// --- Settings ---
app.get('/api/settings', (req, res) => res.json(read(DATA.settings)));

app.put('/api/settings', (req, res) => {
  write(DATA.settings, req.body);
  res.json({ ok: true });
});

// Rename attendance code — updates settings + all attendance data
app.put('/api/settings/rename-code', (req, res) => {
  const { oldCode, newCode } = req.body;
  if (!oldCode || !newCode) return res.status(400).json({ error: 'oldCode and newCode required' });

  const settings = read(DATA.settings);
  const codeEntry = settings.attendanceCodes.find(c => c.code === oldCode);
  if (codeEntry) codeEntry.code = newCode;
  if (settings.resignedDefaultCode === oldCode) settings.resignedDefaultCode = newCode;
  write(DATA.settings, settings);

  const all = read(DATA.attendance);
  for (const ym of Object.keys(all)) {
    for (const empId of Object.keys(all[ym])) {
      for (const date of Object.keys(all[ym][empId])) {
        if (getCode(all[ym][empId][date]) === oldCode) {
          all[ym][empId][date] = { code: newCode, comment: getComment(all[ym][empId][date]) };
        }
      }
    }
  }
  write(DATA.attendance, all);
  res.json({ ok: true });
});

// Rename employee status
app.put('/api/settings/rename-status', (req, res) => {
  const { oldStatus, newStatus } = req.body;
  if (!oldStatus || !newStatus) return res.status(400).json({ error: 'oldStatus and newStatus required' });
  const settings = read(DATA.settings);
  const idx = (settings.employeeStatuses || []).indexOf(oldStatus);
  if (idx !== -1) settings.employeeStatuses[idx] = newStatus;
  write(DATA.settings, settings);
  const employees = read(DATA.employees);
  employees.forEach(emp => { if (emp.status === oldStatus) emp.status = newStatus; });
  write(DATA.employees, employees);
  res.json({ ok: true });
});

// Rename manager
app.put('/api/settings/rename-manager', (req, res) => {
  const { oldName, newName } = req.body;
  if (!oldName || !newName) return res.status(400).json({ error: 'oldName and newName required' });
  const settings = read(DATA.settings);
  const idx = (settings.managers || []).indexOf(oldName);
  if (idx !== -1) settings.managers[idx] = newName;
  write(DATA.settings, settings);
  const employees = read(DATA.employees);
  employees.forEach(emp => { if (emp.manager === oldName) emp.manager = newName; });
  write(DATA.employees, employees);
  res.json({ ok: true });
});

// Rename resignation reason
app.put('/api/settings/rename-reason', (req, res) => {
  const { oldReason, newReason } = req.body;
  if (!oldReason || !newReason) return res.status(400).json({ error: 'oldReason and newReason required' });
  const settings = read(DATA.settings);
  const idx = (settings.resignationReasons || []).indexOf(oldReason);
  if (idx !== -1) settings.resignationReasons[idx] = newReason;
  write(DATA.settings, settings);
  const employees = read(DATA.employees);
  employees.forEach(emp => { if (emp.resignReason === oldReason) emp.resignReason = newReason; });
  write(DATA.employees, employees);
  res.json({ ok: true });
});

// --- Attrition ---
app.get('/api/attrition/:year', (req, res) => {
  const year = parseInt(req.params.year);
  const employees = read(DATA.employees);
  const monthly = [];
  let ytdAttrition = 0;

  for (let m = 1; m <= 12; m++) {
    const monthStart = `${year}-${String(m).padStart(2, '0')}-01`;
    const daysInMonth = new Date(year, m, 0).getDate();
    const monthEnd = `${year}-${String(m).padStart(2, '0')}-${daysInMonth}`;

    const beginCount = employees.filter(e => {
      if (!e.doj || e.doj >= monthStart) return false;
      if (e.status === 'Resigned' && e.resignDate && e.resignDate < monthStart) return false;
      return true;
    }).length;

    const endCount = employees.filter(e => {
      if (!e.doj || e.doj > monthEnd) return false;
      if (e.status === 'Resigned' && e.resignDate && e.resignDate <= monthEnd) return false;
      return true;
    }).length;

    const monthAttrition = employees.filter(e => {
      if (e.status !== 'Resigned' || !e.resignDate) return false;
      return e.resignDate >= monthStart && e.resignDate <= monthEnd;
    }).length;

    ytdAttrition += monthAttrition;
    const avgCount = (beginCount + endCount) / 2;
    const monthlyRate = avgCount > 0 ? monthAttrition / avgCount : 0;

    monthly.push({ month: m, monthName: new Date(year, m - 1).toLocaleString('en-US', { month: 'long' }), monthAttrition, beginCount, endCount, avgCount, monthlyRate, ytdAttrition });
  }

  const yearBeginCount = monthly[0].beginCount;
  const yearEndCount = monthly[11].endCount;
  const yearAvgCount = (yearBeginCount + yearEndCount) / 2;
  const yearlyRate = yearAvgCount > 0 ? ytdAttrition / yearAvgCount : 0;

  const departed = employees
    .filter(e => e.status === 'Resigned' && e.resignDate && e.resignDate.startsWith(String(year)))
    .map(e => ({
      employeeId: e.employeeId, name: e.name, doj: e.doj, resignDate: e.resignDate,
      reason: e.resignReason || '',
      tenureYears: e.doj ? parseFloat(((new Date(e.resignDate) - new Date(e.doj)) / (365.25 * 86400000)).toFixed(2)) : 0
    }));

  res.json({ year, monthly, yearBeginCount, yearEndCount, yearAvgCount, yearlyRate, totalAttrition: ytdAttrition, departed });
});

// --- Reports ---
app.get('/api/reports/monthly/:yearMonth', (req, res) => {
  const employees = read(DATA.employees);
  const all = read(DATA.attendance);
  const monthData = all[req.params.yearMonth] || {};
  const settings = read(DATA.settings);
  const codes = settings.attendanceCodes.map(c => c.code);
  const manager = req.query.manager || '';

  const filtered = manager ? employees.filter(e => e.manager === manager) : employees;

  const report = filtered.map(emp => {
    const days = monthData[emp.id] || {};
    const summary = {};
    codes.forEach(c => summary[c] = 0);
    Object.values(days).forEach(entry => {
      const code = getCode(entry);
      if (summary[code] !== undefined) summary[code]++;
      else summary[code] = 1;
    });
    return { id: emp.id, name: emp.name, manager: emp.manager, summary };
  });
  res.json(report);
});

app.get('/api/reports/absences/:yearMonth', (req, res) => {
  const employees = read(DATA.employees);
  const all = read(DATA.attendance);
  const monthData = all[req.params.yearMonth] || {};
  const settings = read(DATA.settings);
  const manager = req.query.manager || '';

  // Get absence codes from settings
  const absenceCodes = settings.attendanceCodes.filter(c => c.isAbsence).map(c => c.code);

  const filtered = manager ? employees.filter(e => e.manager === manager) : employees;
  const result = [];

  filtered.forEach(emp => {
    const days = monthData[emp.id] || {};
    const absentDays = [];
    Object.entries(days).forEach(([date, entry]) => {
      const code = getCode(entry);
      const comment = getComment(entry);
      if (absenceCodes.includes(code)) {
        absentDays.push({ date, code, comment });
      }
    });
    if (absentDays.length > 0) {
      absentDays.sort((a, b) => a.date.localeCompare(b.date));
      result.push({ id: emp.id, name: emp.name, manager: emp.manager, absentDays });
    }
  });
  res.json(result);
});

// Auto-seed: generate dummy attendance for current month if attendance.json is empty
function seedAttendance() {
  const attendance = read(DATA.attendance);
  if (Object.keys(attendance).length > 0) return;

  const employees = read(DATA.employees);
  if (employees.length === 0) return;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const yearMonth = `${year}-${String(month).padStart(2, '0')}`;
  const today = now.getDate();
  const daysInMonth = new Date(year, month, 0).getDate();

  const codes = ['P', 'PTO', 'UPTO', 'ALOP', 'NCNS'];
  const data = {};
  data[yearMonth] = {};

  employees.forEach((emp, i) => {
    const empData = {};
    // Fill up to 3 days before today (leave last few empty for alerts)
    const fillUntil = Math.max(1, today - 3);

    for (let d = 1; d <= fillUntil; d++) {
      const dateStr = `${yearMonth}-${String(d).padStart(2, '0')}`;
      const dayOfWeek = new Date(year, month - 1, d).getDay();

      // Skip dates before DOJ
      if (emp.doj && dateStr < emp.doj) continue;

      if (dayOfWeek === 0 || dayOfWeek === 6) {
        empData[dateStr] = { code: 'WO', comment: '' };
      } else if (d === 1 && month === 1) {
        empData[dateStr] = { code: 'Holiday', comment: '' };
      } else if (d === 26 && month === 1) {
        empData[dateStr] = { code: 'Holiday', comment: '' };
      } else if (d === 15 && month === 8) {
        empData[dateStr] = { code: 'Holiday', comment: '' };
      } else {
        // ~10% chance of absence, varied per employee
        const rand = Math.sin(i * 100 + d * 7) * 10000;
        if (rand - Math.floor(rand) < 0.1) {
          const absCode = codes[1 + (Math.floor(Math.abs(rand)) % 4)];
          empData[dateStr] = { code: absCode, comment: absCode === 'NCNS' ? 'No call no show' : absCode === 'ALOP' ? 'Absent without approval' : '' };
        } else {
          empData[dateStr] = { code: 'P', comment: '' };
        }
      }
    }
    data[yearMonth][emp.id] = empData;
  });

  write(DATA.attendance, data);
  console.log(`Auto-seeded attendance for ${yearMonth} (filled days 1-${fillUntil})`);
}

seedAttendance();

app.listen(3000, () => console.log('Attendance Tracker+ running at http://localhost:3000'));
