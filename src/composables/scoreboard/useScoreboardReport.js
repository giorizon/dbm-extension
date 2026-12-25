import { ref } from 'vue';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import supabase from '@/components/system/accomplishments/scoreboard/supabase';
import { formatDate, formatTime, reportYear } from '@/utils/scoreboardHelpers';
import { parseRatingNumber, ratingPercentDecimals } from '@/utils/ratingFormat';
import { resolvePeriod, applyPeriodFilter, validateRange } from '@/utils/periodRange';

// ----------------------------------------------------
// Excel helpers (used by the Monitoring Tool exports)
// ----------------------------------------------------
const decodeHtmlEntities = (text) =>
  text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');

// row.particular can hold HTML (e.g. "<strong>9 working days</strong> shall be ...", or whatever
// a contenteditable cell saved). Excel can't render HTML, so this returns plain text, or rich
// text when part of it is bold.
const htmlToExcelText = (html, baseFont = {}) => {
  const source = String(html ?? '');
  const baseBold = !!baseFont.bold;
  const runs = [];
  let bold = false;
  let lastIndex = 0;

  const pushText = (rawText) => {
    let text = decodeHtmlEntities(rawText.replace(/\s+/g, ' '));
    if (!text) return;
    const previous = runs[runs.length - 1];
    // HTML collapses repeated spaces, so don't double up across tag boundaries
    if (text.startsWith(' ') && (!previous || previous.text.endsWith(' ') || previous.text.endsWith('\n'))) {
      text = text.slice(1);
    }
    if (text) runs.push({ text, font: { ...baseFont, bold: baseBold || bold } });
  };
  const pushBreak = () => runs.push({ text: '\n', font: { ...baseFont, bold: baseBold } });

  const tagPattern = /<\/?[a-z][^>]*>/gi;
  let match;
  while ((match = tagPattern.exec(source)) !== null) {
    pushText(source.slice(lastIndex, match.index));
    lastIndex = tagPattern.lastIndex;

    const tag = match[0].toLowerCase();
    if (/^<(strong|b)[\s>]/.test(tag)) bold = true;
    else if (/^<\/(strong|b)>/.test(tag)) bold = false;
    else if (/^<br[\s/>]/.test(tag) || /^<\/(div|p)>/.test(tag)) pushBreak();
  }
  pushText(source.slice(lastIndex));

  while (runs.length && !runs[runs.length - 1].text.trim()) runs.pop();
  while (runs.length && !runs[0].text.trim()) runs.shift();
  if (!runs.length) return '';
  runs[0].text = runs[0].text.trimStart();
  runs[runs.length - 1].text = runs[runs.length - 1].text.trimEnd();

  if (runs.every((run) => run.font.bold === baseBold)) {
    return runs.map((run) => run.text).join('');
  }
  return { richText: runs };
};

// Mirrors the page's displayValue(): 0 / NaN / null / undefined / '' show as blank (so does a
// bare '%', which the page builds when a quarter has no data). Percent strings such as
// "98.4567%" become real percentages, and numbers keep their full value; numFmt only controls
// how many decimals Excel shows.
const toExcelCell = (raw) => {
  if (raw === null || raw === undefined) return {};
  if (typeof raw === 'number') {
    if (Number.isNaN(raw) || raw === 0) return {};
    return { value: raw, numFmt: Number.isInteger(raw) ? '0' : '0.00' };
  }
  const text = String(raw).trim();
  if (text === '' || text === '%') return {};
  if (/^-?\d+(\.\d+)?%$/.test(text)) return { value: parseFloat(text) / 100, numFmt: '0.00%' };
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    const number = Number(text);
    return { value: number, numFmt: Number.isInteger(number) ? '0' : '0.00' };
  }
  return { value: text };
};

// Same rules as the on-screen table (see ratingFormat.js):
//  - "Rating on Efficiency" rows (row.isRating): Basis is a real percentage with a % sign, SMPs have
//    two decimals.
//  - 1st / 2nd Semester and Year-End SPMS Rating columns: two decimals in every row.
const SEMESTER_KEYS = ['sem1_spms', 'sem2_spms', 'year_end_spms'];

const toExcelRatingBasis = (raw) => {
  const number = parseRatingNumber(raw);
  if (number === null) return toExcelCell(raw);
  const decimals = ratingPercentDecimals(number);
  return { value: number / 100, numFmt: decimals ? `0.${'0'.repeat(decimals)}%` : '0%' };
};

const toExcelRatingSmp = (raw) => {
  const number = parseRatingNumber(raw);
  return number === null ? toExcelCell(raw) : { value: number, numFmt: '0.00' };
};

const toExcelRatingCell = (key, raw) => {
  if (key.endsWith('_basis')) return toExcelRatingBasis(raw);
  if (/^q[1-4]_spms$/.test(key)) return toExcelRatingSmp(raw);
  return toExcelCell(raw);
};

// The page hides a plain 0 in these columns, so the sheet leaves it blank too
const toExcelSemesterCell = (raw) => (raw === 0 ? {} : toExcelRatingSmp(raw));

// Cell value + number format for any value column of any row
const toExcelValueCell = (key, raw, isRating) => {
  if (SEMESTER_KEYS.includes(key)) return toExcelSemesterCell(raw);
  return isRating ? toExcelRatingCell(key, raw) : toExcelCell(raw);
};

export function useScoreboardReport() {
  const userUUID = ref(null);
  const userRole = ref(null);
  const CBMS_name = ref(null);
  const CBMS_pos = ref(null);
  const ARD_name = ref(null);
  const ARD_pos = ref(null);
  const scoreboardData1 = ref([]);
  const individual_name = ref(null);

  // Fetch logged-in user profile & role
  const fetchLoggedInUser = async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError) {
      console.error("❌ Error fetching user:", userError);
      return;
    }

    userUUID.value = userData?.user?.id;

    if (userUUID.value) {
      try {
        const { data: profileData, error: profileError } = await supabase
          .from('user_profile_role')
          .select('user_role')
          .eq('user_id', userUUID.value)
          .single();

        if (profileError) {
          console.error("❌ Error fetching user role:", profileError);
          return;
        }
        userRole.value = profileData.user_role;
      } catch (err) {
        console.error("❌ Unexpected error fetching user role:", err);
      }
    }
  };

  // Fetch Signatories
  const fetchCBMS = async () => {
    const { data, error } = await supabase
      .from('view_signatory')
      .select('*')
      .eq('pos_id', '16');

    if (error) {
      console.error("Error fetching CBMS name and position:", error);
      return;
    }

    if (data && data.length > 0) {
      CBMS_name.value = data[0].name;
      CBMS_pos.value = data[0].position;
    }
  };

  const fetchARD = async () => {
    const { data, error } = await supabase
      .from('view_signatory')
      .select('*')
      .eq('pos_id', '4');

    if (error) {
      console.error("Error fetching ARD name and position:", error);
      return;
    }

    if (data && data.length > 0) {
      ARD_name.value = data[0].name;
      ARD_pos.value = data[0].position;
    }
  };

  // Fetch available report years
  const fetchYear = async () => {
    try {
      const { data, error } = await supabase.rpc('get_unique_years');

      if (error) {
        console.error('Error fetching Years:', error);
        return;
      }

      reportYear.value = data.map((item) => ({
        name: item.year.toString(),
        id: item.year
      }));
    } catch (err) {
      console.error('Unexpected error fetching Years:', err);
    }
  };

  // Helper date range calculator
  // Checks the period the user picked (quarter + year, or a custom From / To range).
  // Returns the period to query, or null after telling the user what is missing.
  function pickPeriod(selQuarter, selectedYear, customRange) {
    if (customRange) {
      const rangeError = validateRange(customRange.from, customRange.to);
      if (rangeError) {
        alert(`⚠️ ${rangeError}`);
        return null;
      }
    } else if (!selQuarter || !selectedYear) {
      alert("⚠️ Please select both a quarter and a year before generating the report.");
      return null;
    }
    return resolvePeriod({ quarter: selQuarter, year: selectedYear, range: customRange });
  }

  // Calculate work duration text string
  function calculateWorkDays(todId, baseVal, downtimeVal) {
    const downtime = downtimeVal == null ? 0 : downtimeVal;
    if (todId === 1) return `${baseVal - downtime} calendar days`;
    if (todId === 2) return `${baseVal - downtime} working days`;
    if (todId === 3) return `${baseVal - downtime} working hours`;
    return '—';
  }

  // Generate Table Data
  // customRange: { from, to } for a custom date range, or null to use the quarter + year
  const generateTable = async (selQuarter, selectedYear, customRange = null) => {
    const period = pickPeriod(selQuarter, selectedYear, customRange);
    if (!period) return;

    const [sectionOne, sectionTwo, sectionThree, sectionFour, sectionFive] = await Promise.all([
      applyPeriodFilter(supabase.from('view_section_one').select('*'), 'date_released', period),
      applyPeriodFilter(supabase.from('view_section_two').select('*'), 'date_released', period),
      applyPeriodFilter(supabase.from('view_section_three').select('*'), 'date_released', period),
      applyPeriodFilter(supabase.from('view_section_four').select('*'), 'date_released', period),
      applyPeriodFilter(supabase.from('view_section_five').select('*'), 'date_released', period)
    ]);

    if (sectionOne.error) return console.error('Error fetching section one:', sectionOne.error);
    if (sectionTwo.error) return console.error('Error fetching section two:', sectionTwo.error);
    if (sectionThree.error) return console.error('Error fetching section three:', sectionThree.error);
    if (sectionFour.error) return console.error('Error fetching section four:', sectionFour.error);
    if (sectionFive.error) return console.error('Error fetching section five:', sectionFive.error);

    const twoMap = Object.fromEntries(sectionTwo.data.map(t => [t.scoreboard_id, t]));
    const threeMap = Object.fromEntries(sectionThree.data.map(t => [t.scoreboard_id, t]));
    const fourMap = Object.fromEntries(sectionFour.data.map(t => [t.scoreboard_id, t]));
    const fiveMap = Object.fromEntries(sectionFive.data.map(t => [t.scoreboard_id, t]));

    const mergedData = sectionOne.data.map(one => ({
      ...one,
      ...twoMap[one.scoreboard_id],
      ...threeMap[one.scoreboard_id],
      ...fourMap[one.scoreboard_id],
      ...fiveMap[one.scoreboard_id],
    }));

    mergedData.sort((a, b) => a.pap_id - b.pap_id);

    const processedData = [];
    let currentPapId = null;

    for (const row of mergedData) {
      if (row.pap_id !== currentPapId) {
        currentPapId = row.pap_id;
        processedData.push({
          isHeader: true,
          pap_id: currentPapId,
          pap_label: row.pap_label,
          key: `header-${currentPapId}-${Date.now()}`
        });
      }

      processedData.push({
        scoreboard_id: row.scoreboard_id,
        dms_reference_number: row.dms_reference_number ?? '—',
        pap_label: row.pap_label ?? '-',
        agency: row.agency ?? '—',
        date_received: formatDate(row.date_received),
        date_released: formatDate(row.date_released),
        nature: row.nature ?? '—',
        time_released: formatTime(row.date_released),
        division: row.division ?? '—',
        transaction_type: row.transaction_type ?? '—',
        pp_ipar: row.pp_ipar ?? '—',
        short_name_ipar: row.short_name_ipar ?? '-',
        initials_ipar: row.initials_ipar ?? '-',
        date_forwarded_ipar: formatDate(row.date_forward_ipar) ?? '—',
        time_forwarded_ipar: formatTime(row.date_forward_ipar) ?? '—',
        pp_spar: row.pp_spar ?? '—',
        short_name_spar: row.short_name_spar ?? '-',
        initials_spar: row.initials_spar ?? '-',
        date_forwarded_spar: formatDate(row.date_forward_spar) ?? '—',
        time_forwarded_spar: formatTime(row.date_forward_spar) ?? '—',
        pp_dpar: row.pp_dpar ?? '—',
        short_name_dpar: row.short_name_dpar ?? '-',
        initials_dpar: row.initials_dpar ?? '-',
        date_forwarded_dpar: formatDate(row.date_forward_dpar) ?? '—',
        time_forwarded_dpar: formatTime(row.date_forward_dpar) ?? '—',
        pp_opar: row.pp_opar ?? '—',
        date_released_opar: formatDate(row.date_forward_opar) ?? '—',
        time_released_opar: formatTime(row.date_forward_opar) ?? '—',
        
        // Duration Calculations
        numberDaysWork_ipar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_ipar : row.tod_id === 2 ? row.working_days_ipar : row.working_hours_ipar, row.downtime_ipar),
        numberDaysWork_spar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_spar : row.tod_id === 2 ? row.working_days_spar : row.working_hours_spar, row.downtime_spar),
        numberDaysWork_dpar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_dpar : row.tod_id === 2 ? row.working_days_dpar : row.working_hours_dpar, row.downtime_dpar),
        numberDaysWork_opar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_opar : row.tod_id === 2 ? row.working_days_opar : row.working_hours_opar, row.total_downtime),

        all_remarks: row.all_remarks ?? '-',
        isHeader: false,
        key: row.dms_reference_number,
      });
    }

    scoreboardData1.value = processedData;
  };

  // customRange: { from, to } for a custom date range, or null to use the quarter + year
  const generateTable2 = async (selQuarter, selectedYear, userRole, customRange = null) => {
    const period = pickPeriod(selQuarter, selectedYear, customRange);
    if (!period) return;

    let allowedScoreboardIds = [];

    try {
      const { data: subqueryData, error: subqueryError } = await supabase
        .from('scoreboard_technical_process')
        .select('scoreboard_id')
        .not('date_released', 'is', null);

      if (subqueryError) {
        console.error('Error executing subquery:', subqueryError);
        return;
      }

      const subqueryIds = subqueryData.map(item => item.scoreboard_id);

      if (subqueryIds.length === 0) {
        console.warn('⚠️ Subquery returned 0 scoreboard IDs.');
        alert('No released scoreboards found.');
        return;
      }

      const { data: processData, error: processError } = await supabase
        .from('scoreboard_technical_process')
        .select('scoreboard_id, level, owner_id')
        .eq('owner_id', userUUID.value)
        .eq('level', userRole)
        .in('scoreboard_id', subqueryIds); 

      if (processError) {
        console.error('Error executing outer query:', processError);
        return;
      }

      allowedScoreboardIds = processData.map(item => item.scoreboard_id);

      if (allowedScoreboardIds.length === 0) {
        alert('⚠️ Query finished, but found 0 matching scoreboard IDs.');
        return;
      }

    } catch (err) {
      console.error('Unexpected error fetching process scoreboard IDs:', err);
      return;
    }

    const [sectionOne, sectionTwo, sectionThree, sectionFour, sectionFive] = await Promise.all([
      applyPeriodFilter(supabase.from('view_section_one').select('*'), 'date_released', period).in('scoreboard_id', allowedScoreboardIds),
      applyPeriodFilter(supabase.from('view_section_two').select('*'), 'date_released', period).in('scoreboard_id', allowedScoreboardIds),
      applyPeriodFilter(supabase.from('view_section_three').select('*'), 'date_released', period).in('scoreboard_id', allowedScoreboardIds),
      applyPeriodFilter(supabase.from('view_section_four').select('*'), 'date_released', period).in('scoreboard_id', allowedScoreboardIds),
      applyPeriodFilter(supabase.from('view_section_five').select('*'), 'date_released', period).in('scoreboard_id', allowedScoreboardIds)
    ]);

    if (sectionOne.error) return console.error('Error fetching section one:', sectionOne.error);
    if (sectionTwo.error) return console.error('Error fetching section two:', sectionTwo.error);
    if (sectionThree.error) return console.error('Error fetching section three:', sectionThree.error);
    if (sectionFour.error) return console.error('Error fetching section four:', sectionFour.error);
    if (sectionFive.error) return console.error('Error fetching section five:', sectionFive.error);

    const twoMap = Object.fromEntries(sectionTwo.data.map(t => [t.scoreboard_id, t]));
    const threeMap = Object.fromEntries(sectionThree.data.map(t => [t.scoreboard_id, t]));
    const fourMap = Object.fromEntries(sectionFour.data.map(t => [t.scoreboard_id, t]));
    const fiveMap = Object.fromEntries(sectionFive.data.map(t => [t.scoreboard_id, t]));

    const mergedData = sectionOne.data.map(one => ({
      ...one,
      ...twoMap[one.scoreboard_id],
      ...threeMap[one.scoreboard_id],
      ...fourMap[one.scoreboard_id],
      ...fiveMap[one.scoreboard_id],
    }));

    mergedData.sort((a, b) => a.pap_id - b.pap_id);

    const processedData = [];
    let currentPapId = null;

    for (const row of mergedData) {
      if (row.pap_id !== currentPapId) {
        currentPapId = row.pap_id;
        processedData.push({
          isHeader: true,
          pap_id: currentPapId,
          pap_label: row.pap_label,
          key: `header-${currentPapId}-${Date.now()}`
        });
      }

      processedData.push({
        scoreboard_id: row.scoreboard_id,
        dms_reference_number: row.dms_reference_number ?? '—',
        pap_label: row.pap_label ?? '-',
        agency: row.agency ?? '—',
        date_received: formatDate(row.date_received),
        date_released: formatDate(row.date_released),
        nature: row.nature ?? '—',
        time_released: formatTime(row.date_released),
        division: row.division ?? '—',
        transaction_type: row.transaction_type ?? '—',
        pp_ipar: row.pp_ipar ?? '—',
        short_name_ipar: row.short_name_ipar ?? '-',
        initials_ipar: row.initials_ipar ?? '-',
        date_forwarded_ipar: formatDate(row.date_forward_ipar) ?? '—',
        time_forwarded_ipar: formatTime(row.date_forward_ipar) ?? '—',
        pp_spar: row.pp_spar ?? '—',
        short_name_spar: row.short_name_spar ?? '-',
        initials_spar: row.initials_spar ?? '-',
        date_forwarded_spar: formatDate(row.date_forward_spar) ?? '—',
        time_forwarded_spar: formatTime(row.date_forward_spar) ?? '—',
        pp_dpar: row.pp_dpar ?? '—',
        short_name_dpar: row.short_name_dpar ?? '-',
        initials_dpar: row.initials_dpar ?? '-',
        date_forwarded_dpar: formatDate(row.date_forward_dpar) ?? '—',
        time_forwarded_dpar: formatTime(row.date_forward_dpar) ?? '—',
        pp_opar: row.pp_opar ?? '—',
        date_released_opar: formatDate(row.date_forward_opar) ?? '—',
        time_released_opar: formatTime(row.date_forward_opar) ?? '—',
        
        numberDaysWork_ipar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_ipar : row.tod_id === 2 ? row.working_days_ipar : row.working_hours_ipar, row.downtime_ipar),
        numberDaysWork_spar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_spar : row.tod_id === 2 ? row.working_days_spar : row.working_hours_spar, row.downtime_spar),
        numberDaysWork_dpar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_dpar : row.tod_id === 2 ? row.working_days_dpar : row.working_hours_dpar, row.downtime_dpar),
        numberDaysWork_opar: calculateWorkDays(row.tod_id, row.tod_id === 1 ? row.calendar_days_opar : row.tod_id === 2 ? row.working_days_opar : row.working_hours_opar, row.total_downtime),

        all_remarks: row.all_remarks ?? '-',
        isHeader: false,
        key: row.dms_reference_number,
      });
    }

    scoreboardData1.value = processedData;
  };

  const printSection = () => {
    const printContents = document.getElementById('printSection').innerHTML;
    const originalContents = document.body.innerHTML;
    document.body.innerHTML = printContents;
    window.print();
    document.body.innerHTML = originalContents;
    window.location.reload();
  };

  const fetchIndividual = async () => {
    const { data, error } = await supabase
      .from('view_signatory_role')
      .select('*')
      .eq('user_id', userUUID.value);

    if (error || !data?.length) return console.error("Error fetching individual name", error);
    individual_name.value = data[0].name;
  };

  // ----------------------------------------------------
  // Export Scoreboard Data to formatted Excel File (.xlsx)
  // ----------------------------------------------------
  const exportToExcel = async (dateRange = '', selectedYearName = '', options = {}) => {
    if (!scoreboardData1.value || scoreboardData1.value.length === 0) {
      alert("⚠️ No data available to export.");
      return;
    }
    if(userRole.value ==='Releasing Data'){
        userRole.value = 'P.R.I.M.E. Officer Designate'
    }
    const {
      rdName = CBMS_name.value || '',
      rdPos = CBMS_pos.value || '',
      extensionName = ''
    } = options;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Transactions Scoreboard');

    // 1. PAGE TITLE HEADER
    worksheet.addRow([individual_name.value || 'Department of Budget and Management RO XIII']);
    worksheet.addRow(['List of requests received and acted transaction']);
    worksheet.addRow([`For the Period Covered ${[dateRange, selectedYearName].filter(Boolean).join(', ')}`]);
    worksheet.addRow([]); // Blank spacing row

    worksheet.getCell('A1').font = { bold: true, size: 14 };
    worksheet.getCell('A2').font = { bold: true, size: 12 };
    worksheet.getCell('A3').font = { italic: true, size: 11 };

    // 2. TABLE HEADERS (2-Row Structure)
    const headerRow1 = [
      'Particulars(1)', '', '', '',
      'DMS Reference Number (2)',
      'Date and Time Received by the Records Section(3)',
      'Type of Transaction (4)',
      'IPAR (5)', '', '',
      'Asst. DC/Sr. BMS (6)', '', '', '',
      'DPAR (7)', '', '',
      'OPAR (8)', '', '',
      'Remarks (e.g. Downtime)(9)'
    ];

    const headerRow2 = [
      'P/A/P No.(1.1)', 'TS-in-Charge (1.2)', 'Agency name(1.3)', 'Nature of Transacation(1.4)',
      '', '', '',
      'Prescribed Period(5.1)', 'Date and Time forwarded to Asst. DC/ Sr. BMS (5.2)', 'No. of Working Days/Working Hours/Calendar Days Acted Upon(5.3)',
      'Prescribed Period(6.1)', 'Reviewed by(6.2)', 'Date and Time Forwaded to DC(6.3)', 'No. of Working Days/Working Hours/Calendar Days Acted Upon(6.4)',
      'Prescribed Period(7.1)', 'Date and Time Forwaded to ARD/RD(7.2)', 'No. of Working Days/Working Hours/Calendar Days Acted Upon(7.3)',
      'Prescribed Period(8.1)', 'Date and Time Released(8.2)', 'No. of Working Days/Working Hours/Calendar Days Acted Upon(8.3)',
      ''
    ];

    worksheet.addRow(headerRow1); // Row 5
    worksheet.addRow(headerRow2); // Row 6

    // Header Merges
    const headerMerges = [
      { top: 5, left: 1, bottom: 5, right: 4 },   // Particulars
      { top: 5, left: 8, bottom: 5, right: 10 },  // IPAR
      { top: 5, left: 11, bottom: 5, right: 14 }, // Asst. DC/Sr. BMS
      { top: 5, left: 15, bottom: 5, right: 17 }, // DPAR
      { top: 5, left: 18, bottom: 5, right: 20 }, // OPAR

      { top: 5, left: 5, bottom: 6, right: 5 },   // DMS Ref No
      { top: 5, left: 6, bottom: 6, right: 6 },   // Date Received
      { top: 5, left: 7, bottom: 6, right: 7 },   // Transaction Type
      { top: 5, left: 21, bottom: 6, right: 21 }  // Remarks
    ];

    headerMerges.forEach(m => worksheet.mergeCells(m.top, m.left, m.bottom, m.right));

    // Style Header Rows
    for (let r = 5; r <= 6; r++) {
      const row = worksheet.getRow(r);
      row.eachCell(cell => {
        cell.font = { bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE6E6E6' }
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
    }

    // 3. DATA ROWS
    let itemCounter = 0;
    scoreboardData1.value.forEach((item) => {
      if (item.isHeader) {
        const rowValues = new Array(21).fill('');
        rowValues[0] = `PAP ${item.pap_id} - ${item.pap_label}`;

        const addedRow = worksheet.addRow(rowValues);
        const rowNum = addedRow.number;

        worksheet.mergeCells(rowNum, 1, rowNum, 21);

        const cell = addedRow.getCell(1);
        cell.font = { bold: true };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE6F0FF' }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };

        for (let col = 1; col <= 21; col++) {
          addedRow.getCell(col).border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        }
      } else {
        itemCounter++;
        const rowValues = [
          itemCounter,
          `${item.short_name_ipar || ''}-${item.initials_ipar || ''}`,
          item.agency || '',
          item.nature || '',
          item.dms_reference_number || '',
          item.date_received || '',
          item.transaction_type || '',
          item.pp_ipar || '',
          `${item.date_forwarded_ipar || ''}${item.time_forwarded_ipar ? ', ' + item.time_forwarded_ipar : ''}`,
          item.numberDaysWork_ipar || '',
          item.pp_spar || '',
          `${item.short_name_spar || ''}-${item.initials_spar || ''}`,
          `${item.date_forwarded_spar || ''}${item.time_forwarded_spar ? ', ' + item.time_forwarded_spar : ''}`,
          item.numberDaysWork_spar || '',
          item.pp_dpar || '',
          `${item.date_forwarded_dpar || ''}${item.time_forwarded_dpar ? ', ' + item.time_forwarded_dpar : ''}`,
          item.numberDaysWork_dpar || '',
          item.pp_opar || '',
          `${item.date_released_opar || ''}${item.time_released_opar ? ', ' + item.time_released_opar : ''}`,
          item.numberDaysWork_opar || '',
          item.all_remarks || ''
        ];

        const addedRow = worksheet.addRow(rowValues);

        addedRow.eachCell(cell => {
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        });
      }
    });

    // 4. SIGNATORIES SECTION
    worksheet.addRow([]);
    worksheet.addRow([]);

    const sigLabelRow = worksheet.addRow([]);
    sigLabelRow.getCell(1).value = 'Prepared by:';
    sigLabelRow.getCell(6).value = 'Reviewed by:';
    sigLabelRow.getCell(12).value = 'Approved by:';

    [1, 6, 12].forEach(col => {
      sigLabelRow.getCell(col).font = { bold: true };
    });

    worksheet.addRow([]); // Blank line for signature spacing

    const sigNameRow = worksheet.addRow([]);
    sigNameRow.getCell(1).value = individual_name.value || 'JUDI D. ACDAL';
    sigNameRow.getCell(6).value = ARD_name.value || '';
    sigNameRow.getCell(12).value = `${rdName}${extensionName ? ', ' + extensionName : ''}`;

    [1, 6, 12].forEach(col => {
      sigNameRow.getCell(col).font = { bold: true, underline: true };
    });

    const sigPosRow = worksheet.addRow([]);
    sigPosRow.getCell(1).value = userRole.value || 'P.R.I.M.E. Officer Designated';
    sigPosRow.getCell(6).value = ARD_pos.value || '';
    sigPosRow.getCell(12).value = rdPos;

    // 5. COLUMN WIDTHS
    worksheet.columns.forEach(column => {
      column.width = 18;
    });
    worksheet.getColumn(1).width = 8; // Narrower index column

    // 6. GENERATE AND SAVE
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    saveAs(blob, `Scoreboard_Monitoring_${[dateRange, selectedYearName].filter(Boolean).join(', ') || 'Report'}.xlsx`);
  };
  // For Monitoring Tool 1 export
  // Monitoring Tool exports: "January 1 to March 31, 2026" for a quarter report. A custom date range
  // is passed with no year, since its dates already carry theirs.
  const periodCoveredText = (fromDate, toDate, year) => [`${fromDate} to ${toDate}`, year].filter(Boolean).join(', ');
  const periodFileSuffix = (fromDate, toDate, year) =>
    year ? `_${year}` : (fromDate && toDate ? `_${fromDate} to ${toDate}` : '');

  const exportToExcelMT1 = async (fromDate = '', toDate = '', selectedYearName = '', filteredData = [], options = {}) => {
    if (!filteredData || filteredData.length === 0) {
      alert("⚠️ No data available to export.");
      return;
    }

    const {
      individualName = '',
      pmsLevel = '',
      divisionChief = '',
      ardName = '',
      ardPos = '',
      rdName = '',
      rdPos = '',
      extensionName = ''
    } = options;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('LGU Budget Review');

    // ----------------------------------------------------
    // 1. PAGE TITLE BLOCK
    // ----------------------------------------------------
    worksheet.addRow(['MONITORING TOOL 1: LGU BUDGET REVIEW']);
    worksheet.addRow([`FOR THE PERIOD COVERED ${periodCoveredText(fromDate, toDate, selectedYearName)}`]);
    worksheet.addRow([]); // Blank spacing row

    worksheet.getCell('A1').font = { bold: true, size: 14 };
    worksheet.getCell('A2').font = { bold: true, size: 11, italic: true };

    // ----------------------------------------------------
    // 2. TABLE HEADERS (2-Row Structure - 12 Columns Total)
    // ----------------------------------------------------
    const headerRow1 = [
      'PARTICULARS',
      '1st Quarter', '',
      '2nd Quarter', '',
      '1st Semester SPMS Rating',
      '3rd Quarter', '',
      '4th Quarter', '',
      '2nd Semester SPMS Rating',
      'Year-End SPMS Rating'
    ];

    const headerRow2 = [
      '', // Placeholder for PARTICULARS rowspan merge
      'Basis', 'SMPs',
      'Basis', 'SMPs',
      '', // Placeholder for 1st Semester SPMS Rating rowspan merge
      'Basis', 'SMPs',
      'Basis', 'SMPs',
      '', // Placeholder for 2nd Semester SPMS Rating rowspan merge
      ''  // Placeholder for Year-End SPMS Rating rowspan merge
    ];

    worksheet.addRow(headerRow1); // Row 4
    worksheet.addRow(headerRow2); // Row 5

    // Header Cell Merges (Rowspan & Colspan)
    const headerMerges = [
      { top: 4, left: 1, bottom: 5, right: 1 },   // PARTICULARS (Col A, Rows 4-5)
      { top: 4, left: 2, bottom: 4, right: 3 },   // 1st Quarter (Cols B-C, Row 4)
      { top: 4, left: 4, bottom: 4, right: 5 },   // 2nd Quarter (Cols D-E, Row 4)
      { top: 4, left: 6, bottom: 5, right: 6 },   // 1st Semester SPMS Rating (Col F, Rows 4-5)
      { top: 4, left: 7, bottom: 4, right: 8 },   // 3rd Quarter (Cols G-H, Row 4)
      { top: 4, left: 9, bottom: 4, right: 10 },  // 4th Quarter (Cols I-J, Row 4)
      { top: 4, left: 11, bottom: 5, right: 11 }, // 2nd Semester SPMS Rating (Col K, Rows 4-5)
      { top: 4, left: 12, bottom: 5, right: 12 }  // Year-End SPMS Rating (Col L, Rows 4-5)
    ];

    headerMerges.forEach(m => {
      worksheet.mergeCells(m.top, m.left, m.bottom, m.right);
    });

    // Style Header Rows
    for (let r = 4; r <= 5; r++) {
      const row = worksheet.getRow(r);
      for (let col = 1; col <= 12; col++) {
        const cell = row.getCell(col);
        cell.font = { bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE6E6E6' }
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
    }
    // ----------------------------------------------------
    // 3. DATA ROWS (Iterating over scoreboardData)
    // ----------------------------------------------------
    filteredData.forEach((row) => {
      // A. Handle Spacer Rows (e.g., customHeight: '20px' with no particular text)
      if (!row.particular && row.customHeight) {
        worksheet.addRow([]);
        return;
      }

      // B. Handle Section / Dimension Header Rows (e.g., "Dimension: Efficiency", "As Technical Staff")
      const isSectionHeader = row.isItalic || (row.isBold && !row.q1_basis && !row.q2_basis && !row.q3_basis && !row.q4_basis && !row.sem1_spms);
      if (isSectionHeader) {
        const addedRow = worksheet.addRow([row.particular, ...new Array(11).fill('')]);
        const rowNum = addedRow.number;
        worksheet.mergeCells(rowNum, 1, rowNum, 12);

        const cell = addedRow.getCell(1);
        cell.font = { bold: !!row.isBold, italic: !!row.isItalic, size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF2F2F2' } // Light gray background for section banners
        };

        for (let col = 1; col <= 12; col++) {
          addedRow.getCell(col).border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        }
        return;
      }

      // C. Handle Standard Metric / Summary Data Rows
      const val = (v) => (v != null && v !== '' ? v : ' ');
      const rowValues = [
        row.particular || '',
        val(row.q1_basis),
        val(row.q1_spms),
        val(row.q2_basis),
        val(row.q2_spms),
        val(row.sem1_spms),
        val(row.q3_basis),
        val(row.q3_spms),
        val(row.q4_basis),
        val(row.q4_spms),
        val(row.sem2_spms),
        val(row.year_end_spms)
      ];

      const addedRow = worksheet.addRow(rowValues);

      // Semester / Year-End SPMS Rating columns: two decimals in every row.
      // "Rating on Efficiency" rows also get Basis as a percentage and SMPs with two decimals.
      const formattedColumns = { sem1_spms: 6, sem2_spms: 11, year_end_spms: 12 };
      if (row.isRating) {
        Object.assign(formattedColumns, {
          q1_basis: 2, q1_spms: 3,
          q2_basis: 4, q2_spms: 5,
          q3_basis: 7, q3_spms: 8,
          q4_basis: 9, q4_spms: 10
        });
      }
      Object.entries(formattedColumns).forEach(([key, col]) => {
        const { value, numFmt } = toExcelValueCell(key, row[key], row.isRating);
        const cell = addedRow.getCell(col);
        if (value !== undefined) cell.value = value;
        else if (row[key] === 0) cell.value = ' '; // a plain 0 is hidden on the page
        if (numFmt) cell.numFmt = numFmt;
      });

      addedRow.eachCell((cell, colNumber) => {
        const horizontalAlign = colNumber === 1 ? 'left' : 'center';
        cell.alignment = { vertical: 'middle', horizontal: horizontalAlign, wrapText: true };

        // Apply styling based on row flags (isBold, isLarge)
        cell.font = {
          bold: !!row.isBold,
          size: row.isLarge ? 12 : 11
        };

        if (row.isBold) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF9F9F9' } // Subtle highlight for summary/rating rows
          };
        }

        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
    });
    const endRow = Math.max(17, worksheet.rowCount); // Ensures rows 4 to 17 are covered
    for (let r = 4; r <= endRow; r++) {
      const row = worksheet.getRow(r);
      for (let col = 1; col <= 12; col++) {
        const cell = row.getCell(col);
        // Apply thin border to all 4 sides while preserving existing font/fill/alignment
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
    }
    // ----------------------------------------------------
    // 4. SIGNATORIES SECTION (4 Signatory Blocks)
    // ----------------------------------------------------
    worksheet.addRow([]); // Blank line spacing
    worksheet.addRow([]); // Blank line spacing

    const sigLabelRow = worksheet.addRow([]);
    sigLabelRow.getCell(1).value = 'Prepared by:';
    sigLabelRow.getCell(3).value = 'Reviewed by:';
    sigLabelRow.getCell(6).value = 'Approved by:';

    [1, 4, 7].forEach(col => {
      sigLabelRow.getCell(col).font = { bold: true };
    });

    worksheet.addRow([]); // Blank row for signature spacing

    const sigNameRow = worksheet.addRow([]);
    sigNameRow.getCell(1).value = individualName;
    sigNameRow.getCell(3).value = divisionChief;
    sigNameRow.getCell(7).value = ardName;
    sigNameRow.getCell(10).value = `${rdName}${extensionName ? ', ' + extensionName : ''}`;

    [1, 4, 7, 10].forEach(col => {
      sigNameRow.getCell(col).font = { bold: true, underline: true };
    });

    const sigPosRow = worksheet.addRow([]);
    sigPosRow.getCell(1).value = pmsLevel;
    sigPosRow.getCell(3).value = 'Division Chief';
    sigPosRow.getCell(7).value = ardPos;
    sigPosRow.getCell(10).value = rdPos;

    // ----------------------------------------------------
    // 5. COLUMN WIDTH ADJUSTMENTS
    // ----------------------------------------------------
    const columnWidths = [
      45, // Col 1: PARTICULARS (Wider for descriptions)
      14, // Col 2: Q1 Basis
      14, // Col 3: Q1 SMPs
      14, // Col 4: Q2 Basis
      14, // Col 5: Q2 SMPs
      20, // Col 6: 1st Semester SPMS Rating
      14, // Col 7: Q3 Basis
      14, // Col 8: Q3 SMPs
      14, // Col 9: Q4 Basis
      14, // Col 10: Q4 SMPs
      20, // Col 11: 2nd Semester SPMS Rating
      20  // Col 12: Year-End SPMS Rating
    ];

    columnWidths.forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });
   
    worksheet.getColumn(1).width = 35; // Generous width for PARTICULARS description text
    for (let i = 2; i <= 12; i++) {
      worksheet.getColumn(i).width = 9;
    }

    // ----------------------------------------------------
    // 6. GENERATE AND SAVE FILE
    // ----------------------------------------------------
    const fileName = `Monitoring_Tool_one${periodFileSuffix(fromDate, toDate, selectedYearName)}.xlsx`;

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    saveAs(blob, fileName);
  };

  // Shared by the Monitoring Tool 2 and 3 exports (same 12-column layout; only the title,
  // sheet name, file name and whether `particular` holds HTML differ)
  const exportMonitoringToolToExcel = async (config, fromDate = '', toDate = '', selectedYearName = '', filteredData = [], options = {}) => {
    const { title, sheetName, fileBase, htmlParticulars = false } = config;
    const particularText = (row, baseFont) =>
      htmlParticulars ? htmlToExcelText(row.particular, baseFont) : String(row.particular ?? '').trim();

    if (!filteredData || filteredData.length === 0) {
      alert("⚠️ No data available to export.");
      return;
    }

    const {
      individualName = '',
      pmsLevel = '',
      divisionChief = '',
      ardName = '',
      ardPos = '',
      rdName = '',
      rdPos = '',
      extensionName = ''
    } = options;

    const TOTAL_COLS = 12;
    // Same order as the table columns after PARTICULARS (columns 2-12)
    const VALUE_KEYS = [
      'q1_basis', 'q1_spms',
      'q2_basis', 'q2_spms',
      'sem1_spms',
      'q3_basis', 'q3_spms',
      'q4_basis', 'q4_spms',
      'sem2_spms',
      'year_end_spms'
    ];
    const thinBorder = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
    const solidFill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(sheetName);

    // ----------------------------------------------------
    // 1. PAGE TITLE BLOCK
    // ----------------------------------------------------
    worksheet.addRow([title]);
    worksheet.addRow([`FOR THE PERIOD COVERED ${periodCoveredText(fromDate, toDate, selectedYearName)}`]);
    worksheet.addRow([]); // Blank spacing row

    worksheet.getCell('A1').font = { bold: true, size: 14 };
    worksheet.getCell('A2').font = { bold: true, size: 11, italic: true };

    // ----------------------------------------------------
    // 2. TABLE HEADERS (2-Row Structure - 12 Columns Total)
    // ----------------------------------------------------
    const headerTop = worksheet.rowCount + 1;
    const headerBottom = headerTop + 1;

    worksheet.addRow([
      'PARTICULARS',
      '1st Quarter', '',
      '2nd Quarter', '',
      '1st Semester\nSPMS Rating',
      '3rd Quarter', '',
      '4th Quarter', '',
      '2nd Semester\nSPMS Rating',
      'Year-End\nSPMS Rating'
    ]);
    worksheet.addRow([
      '',
      'Basis', 'SMPs',
      'Basis', 'SMPs',
      '',
      'Basis', 'SMPs',
      'Basis', 'SMPs',
      '',
      ''
    ]);

    [
      [headerTop, 1, headerBottom, 1],   // PARTICULARS
      [headerTop, 2, headerTop, 3],      // 1st Quarter
      [headerTop, 4, headerTop, 5],      // 2nd Quarter
      [headerTop, 6, headerBottom, 6],   // 1st Semester SPMS Rating
      [headerTop, 7, headerTop, 8],      // 3rd Quarter
      [headerTop, 9, headerTop, 10],     // 4th Quarter
      [headerTop, 11, headerBottom, 11], // 2nd Semester SPMS Rating
      [headerTop, 12, headerBottom, 12]  // Year-End SPMS Rating
    ].forEach(([top, left, bottom, right]) => worksheet.mergeCells(top, left, bottom, right));

    for (let r = headerTop; r <= headerBottom; r++) {
      const row = worksheet.getRow(r);
      row.height = 20;
      for (let col = 1; col <= TOTAL_COLS; col++) {
        const cell = row.getCell(col);
        cell.font = { bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.fill = solidFill('FFE6E6E6');
        cell.border = thinBorder;
      }
    }

    // ----------------------------------------------------
    // 3. DATA ROWS
    // ----------------------------------------------------
    filteredData.forEach((row) => {
      const hasValueFields = VALUE_KEYS.some((key) => key in row);
      const baseFont = {
        name: 'Calibri',
        size: row.isLarge ? 12 : 11,
        bold: !!row.isBold,
        italic: !!row.isItalic
      };

      // A. Spacer rows (customHeight with no text and no values)
      if (!row.particular && !hasValueFields) {
        worksheet.addRow([]).height = 15;
        return;
      }

      // B. Section banners ("Dimension: Efficiency", "As Technical Staff", ...): text only, no values.
      // An editable row without value fields (e.g. Tool 3's "AVERAGE RATING", where users type the
      // ratings in) is still a normal row, so it falls through to C.
      if (!hasValueFields && !row.allowEdit) {
        const bannerRow = worksheet.addRow([]);
        bannerRow.getCell(1).value = particularText(row, baseFont);
        worksheet.mergeCells(bannerRow.number, 1, bannerRow.number, TOTAL_COLS);

        const cell = bannerRow.getCell(1);
        cell.font = baseFont;
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        cell.fill = solidFill('FFF2F2F2');
        for (let col = 1; col <= TOTAL_COLS; col++) {
          bannerRow.getCell(col).border = thinBorder;
        }
        return;
      }

      // C. Metric / rating rows
      const dataRow = worksheet.addRow([]);
      dataRow.getCell(1).value = particularText(row, baseFont);
      VALUE_KEYS.forEach((key, index) => {
        const { value, numFmt } = toExcelValueCell(key, row[key], row.isRating);
        const cell = dataRow.getCell(index + 2);
        if (value !== undefined) cell.value = value;
        if (numFmt) cell.numFmt = numFmt;
      });

      for (let col = 1; col <= TOTAL_COLS; col++) {
        const cell = dataRow.getCell(col);
        cell.font = baseFont;
        cell.alignment = {
          vertical: 'middle',
          horizontal: col === 1 ? 'left' : 'center',
          wrapText: true
        };
        if (row.isBold) cell.fill = solidFill('FFF9F9F9');
        cell.border = thinBorder;
      }
    });

    // Spacer rows are empty, so give them the table grid too
    for (let r = headerBottom + 1; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      for (let col = 1; col <= TOTAL_COLS; col++) {
        row.getCell(col).border = thinBorder;
      }
    }

    // ----------------------------------------------------
    // 4. SIGNATORIES SECTION
    // ----------------------------------------------------
    worksheet.addRow([]);
    worksheet.addRow([]);

    const sigLabelRow = worksheet.addRow([]);
    sigLabelRow.getCell(1).value = 'Prepared by:';
    sigLabelRow.getCell(4).value = 'Reviewed by:';
    sigLabelRow.getCell(7).value = 'Approved by:';
    [1, 4, 7].forEach((col) => {
      sigLabelRow.getCell(col).font = { bold: true };
    });

    worksheet.addRow([]); // Blank row for signature spacing

    const sigNameRow = worksheet.addRow([]);
    sigNameRow.getCell(1).value = individualName;
    sigNameRow.getCell(4).value = divisionChief;
    sigNameRow.getCell(7).value = ardName;
    sigNameRow.getCell(10).value = `${rdName}${extensionName ? ', ' + extensionName : ''}`;
    [1, 4, 7, 10].forEach((col) => {
      sigNameRow.getCell(col).font = { bold: true, underline: true };
    });

    const sigPosRow = worksheet.addRow([]);
    sigPosRow.getCell(1).value = pmsLevel;
    sigPosRow.getCell(4).value = 'Division Chief';
    sigPosRow.getCell(7).value = ardPos;
    sigPosRow.getCell(10).value = rdPos;

    // ----------------------------------------------------
    // 5. COLUMN WIDTHS + PRINT SETUP
    // ----------------------------------------------------
    worksheet.getColumn(1).width = 55; // PARTICULARS descriptions
    for (let col = 2; col <= TOTAL_COLS; col++) {
      worksheet.getColumn(col).width = 12;
    }
    [6, 11, 12].forEach((col) => {
      worksheet.getColumn(col).width = 16; // Semester / Year-End rating columns
    });
    worksheet.pageSetup.orientation = 'landscape';
    worksheet.pageSetup.fitToPage = true;
    worksheet.pageSetup.fitToWidth = 1;
    worksheet.pageSetup.fitToHeight = 0; // as many pages tall as needed

    // ----------------------------------------------------
    // 6. GENERATE AND SAVE FILE
    // ----------------------------------------------------
    const fileName = `${fileBase}${periodFileSuffix(fromDate, toDate, selectedYearName)}.xlsx`;

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    saveAs(blob, fileName);
  };

  // For Monitoring Tool 2 export
  const exportToExcelMT2 = (...args) =>
    exportMonitoringToolToExcel({
      title: 'MONITORING TOOL 2: REQUESTS FOR BUDGET AUTHORIZATION AND VARIATION',
      sheetName: 'Monitoring Tool 2',
      fileBase: 'Monitoring_Tool_two',
      htmlParticulars: true // Tool 2's particulars contain <strong> tags
    }, ...args);

  // For Monitoring Tool 3 export
  const exportToExcelMT3 = (...args) =>
    exportMonitoringToolToExcel({
      title: 'MONITORING TOOL 3: AGENCY PERFORMANCE REVIEW',
      sheetName: 'Monitoring Tool 3',
      fileBase: 'Monitoring_Tool_three',
      htmlParticulars: false // Tool 3's particulars are plain text
    }, ...args);

  // For Monitoring Tool 11 export
  const exportToExcelMT11 = (...args) =>
    exportMonitoringToolToExcel({
      title: 'MONITORING TOOL 11: EFFECTIVE AND EFFICIENT DELIVERY OF OTHER TECHNICAL SERVICES',
      sheetName: 'Monitoring Tool 11',
      fileBase: 'Monitoring_Tool_eleven',
      htmlParticulars: true // Tool 11's particulars contain <strong> tags
    }, ...args);
  return {
    userUUID,
    userRole,
    CBMS_name,
    CBMS_pos,
    ARD_name,
    ARD_pos,
    scoreboardData1,
    individual_name,
    fetchLoggedInUser,
    fetchCBMS,
    fetchARD,
    fetchYear,
    generateTable,
    generateTable2,
    printSection,
    fetchIndividual,
    exportToExcel,
    exportToExcelMT1,
    exportToExcelMT2,
    exportToExcelMT3,
    exportToExcelMT11
  };
}