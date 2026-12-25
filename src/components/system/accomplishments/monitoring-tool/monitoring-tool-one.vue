<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useAuthUserStore } from '@/stores/authUser'
import supabase from '@/components/system/accomplishments/scoreboard/supabase';
import "@/assets/css/scoreboardMonitoring.css";
import GeneratingOverlay from './GeneratingOverlay.vue';
import { formatRatingPercent, formatRatingTwoDecimals } from '@/utils/ratingFormat';
import { useScoreboardReport } from "@/composables/scoreboard/useScoreboardReport";
import PeriodModeSelector from '@/components/common/PeriodModeSelector.vue';
import { usePeriodSelection } from '@/composables/scoreboard/usePeriodSelection';
import { quarterSlices, applyQuarterFilter, formatDateLabel } from '@/utils/periodRange';
import {
  //formatDate,
 // formatTime,
  fetchLoggedInUser,
  fetchIndividual,
  fetchUserDivisionId,
  fetchDivisionChief,
  fetchARD,
  fetchRD,
  fetchYear,
  printSection,
  userUUID,
  individual_name,
  //scoreboardData,
  useSelectedLabels,
  reportYear,
  quarter,
  ARD_name,
  ARD_pos,
  RD_name,
  RD_pos,
  divisionChief,
  ExtensionName,
  role_select
} from '@/utils/scoreboardHelpers';

const { 
  exportToExcelMT1,
  //printSection
} = useScoreboardReport();

const handleExportToExcel = () => {
 exportToExcelMT1(
    from_date.value,
    to_date.value,
    activeRange.value ? '' : selectedYearName.value,
    scoreboardData.value,
    {
      individualName: individual_name.value,
      pmsLevel: PMS_level.value,
      divisionChief: divisionChief.value,
      ardName: ARD_name.value,
      ardPos: ARD_pos.value,
      rdName: RD_name.value,
      rdPos: RD_pos.value,
      extensionName: ExtensionName.value
    }
  );
};
const authStore = useAuthUserStore()
const userRole = computed(() => authStore.userRole);

const dialog = ref(false);
const search = ref('');
const formAction = ref({
  formSuccessMessage: '',
  formErrorMessage: ''
});
const isDialogVisible = ref(false);
const selQuarter = ref(null);
const selectedYear = ref(null);
const { dateRange, selectedYearName } = useSelectedLabels(selQuarter, selectedYear);
const from_date = ref('');
const to_date = ref('');
const scoreboardData = ref([]);
const selectedQuarters = ref([]);
// Report by quarter (default) or by a custom From / To date range
const { periodMode, fromDate, toDate } = usePeriodSelection(dateRange, selectedYearName);
// Set while a custom range is reported: { from, to, slices }, slices = the part of each quarter inside the range
const activeRange = ref(null);
// Quarter columns to fill: the ones the range touches, or the ticked checkboxes
const activeQuarters = () => (activeRange.value ? Object.keys(activeRange.value.slices) : selectedQuarters.value);
// Limits a view query to one quarter column: quarter + year, or that quarter's slice of the range
const inPeriod = (query, quarter) => applyQuarterFilter(query, quarter, selectedYear.value, activeRange.value?.slices);
const prescribedDay = ref(null);
const PMS_level = ref('');
const assign_level = ref('');
const totalRowsProcessed = ref(0);
watch(userRole, (newRole) => {
  if (newRole) {
    PMS_level.value = newRole === 'Technical' ? 'Individual' : newRole;
    

    console.log('User Level initialized as:', PMS_level.value);
  }
}, { immediate: true });

console.log('User Level is', PMS_level.value);
assign_level.value = 'Individual';
const processQuarterData = async (quarter) => {  //function for less than 35
  console.log(`Running logic dynamically for: ${quarter}`);
  
  const { data, error, count } = await inPeriod(supabase
    .from('view_mt1')
    .select('*', { count: 'exact' }), quarter)
    .eq('owner_id', userUUID.value)
    .eq('level', assign_level.value)
    .lt('forwarded_days', prescribedDay.value); 

  if (error) {
    console.error(`Error fetching data for ${quarter}:`, error);
    return 0; 
  }
  
  console.log(`Total rows found for ${quarter}:`, count);

  return count; 
};

const processQuarterData2 = async (quarter) => {  //function for less than and greater than 35
  console.log(`Running logic dynamically for: ${quarter}`);
  
  const { data, error, count } = await inPeriod(supabase
    .from('view_mt1')
    .select('*', { count: 'exact' }), quarter)
    .eq('owner_id', userUUID.value)
    .eq('level', assign_level.value);

  if (error) {
    console.error(`Error fetching data for ${quarter}:`, error);
    return 0; 
  }
  
  console.log(`Total rows found for ${quarter}:`, count);
  return count; 
};
const displayValue = (val) => {
  // Checks if the value is NaN, zero, null, or undefined to keep the table clean
  if (val === 0 || Number.isNaN(val) || val === null || val === undefined || val === '') {
    return '';
  }
  return val;
};
// "Rating on Efficiency" rows (isRating): Basis shows as a percentage, SMPs with two decimals
const displayBasis = (row, val) => (row.isRating ? formatRatingPercent(val) : displayValue(val));
const displaySmp = (row, val) => (row.isRating ? formatRatingTwoDecimals(val) : displayValue(val));
// 1st / 2nd Semester and Year-End SPMS Rating columns: two decimals in every row
const displaySemester = (val) => formatRatingTwoDecimals(displayValue(val));
const generateTable = async (isRecursive = false) => {
 
  // 2. Identify if this is a true recursive loop or a fresh button click
  const isActualRecursive = isRecursive === true;

  // 3. ONLY validate and reset data on the very first execution
  if (!isActualRecursive) {
    // A custom date range replaces the year and quarter checkboxes
    const range = periodMode.value === 'range' ? quarterSlices(fromDate.value, toDate.value) : null;
    if (range?.error) {
      alert(range.error);
      return;
    }

    if (!range) {
      if (!selectedYear.value && (!selectedQuarters.value || selectedQuarters.value.length === 0)) {
        alert("Please select a Year and check at least one Quarter before generating the table.");
        return; 
      } 
      if (!selectedYear.value) {
        alert("Please select a Year");
        return;
      }
      if (!selectedQuarters.value || selectedQuarters.value.length === 0) {
        alert("Please select at least one Quarter checkbox.");
        return;
      }
    }

    activeRange.value = range ? { from: fromDate.value, to: toDate.value, slices: range.slices } : null;

    // Reset layout arrays only on start
    totalRowsProcessed.value = 0;
    scoreboardData.value = [];
  }

  // 4. Set Prescribed Days (Runs on every pass matching current assign_level)
  if (assign_level.value === 'Senior BMS' || assign_level.value === 'Supervising BMS') {
    prescribedDay.value = 40;
  } else if (assign_level.value === 'Individual') {
    prescribedDay.value = 35;
  }
    
  console.log("User selected these quarters:", activeQuarters());
  
  // 5. Process Queries
  const quarterCounts = { '1': 0, '2': 0, '3': 0, '4': 0 };
  const quarterCounts2 = { '1': 0, '2': 0, '3': 0, '4': 0 };
  
  for (const quarter of activeQuarters()) {
    const within_prescribed = await processQuarterData(quarter);
    const all_PMS = await processQuarterData2(quarter);
    quarterCounts[quarter] = within_prescribed; 
    quarterCounts2[quarter] = all_PMS; 

    totalRowsProcessed.value += all_PMS; // Accumulates nicely across calls now!
  }

  // 6. Calculate Efficiency Metrics
  const metrics = {};
  ['1', '2', '3', '4'].forEach(q => {
    const within = quarterCounts[q];
    const total = quarterCounts2[q];

    if (!total || total === 0) {
      metrics[q] = { efficiency: '', smp: '' };
    } else {
      const eff = (within / total) * 100;
      metrics[q] = {
        efficiency: eff,
        smp: eff === 100 ? 5 : 1 
      };
    }
  });

  const calculateAverage = (valuesArray) => {
    const validValues = valuesArray.filter(v => typeof v === 'number');
    if (validValues.length === 0) return '';
    const sum = validValues.reduce((a, b) => a + b, 0);
    return sum / validValues.length;
  };

  const allQuartersSelected = activeQuarters().length === 4;
  const first_sem_ave = calculateAverage([metrics['1'].smp, metrics['2'].smp]);
  const second_sem_ave = calculateAverage([metrics['3'].smp, metrics['4'].smp]);
  const year_ave = allQuartersSelected 
    ? calculateAverage([metrics['1'].smp, metrics['2'].smp, metrics['3'].smp, metrics['4'].smp])
    : '';

  // 7. Update Period Coverage text
  if (selectedQuarters.value.includes('1')) from_date.value = 'January 1';
  else if (selectedQuarters.value.includes('2')) from_date.value = 'April 1';
  else if (selectedQuarters.value.includes('3')) from_date.value = 'July 1';
  else if (selectedQuarters.value.includes('4')) from_date.value = 'October 1';

  if (selectedQuarters.value.includes('4')) to_date.value = 'December 31';
  else if (selectedQuarters.value.includes('3')) to_date.value = 'September 30';
  else if (selectedQuarters.value.includes('2')) to_date.value = 'June 30';
  else if (selectedQuarters.value.includes('1')) to_date.value = 'March 31';

  // A custom date range shows its own From and To dates
  if (activeRange.value) {
    from_date.value = formatDateLabel(activeRange.value.from);
    to_date.value = formatDateLabel(activeRange.value.to);
  }

  console.log('Prescribed Day', prescribedDay.value);

  // 8. Gather calculations payload 
  const computedPayload = {
    quarterCounts,
    quarterCounts2,
    metrics,
    first_sem_ave,
    second_sem_ave,
    year_ave
  };
  
  if (PMS_level.value === 'Senior BMS' || PMS_level.value === 'Supervising BMS') {
    if (assign_level.value === 'Individual') {
      tableContent2(computedPayload); // Appends the Technical Staff section
      
      assign_level.value = PMS_level.value; // Switch context to Supervisor/Senior
      
   
      await generateTable(true); 
    }
    else {
       tableContent3(computedPayload); // Appends the Review Function section sequentially
    }
  } else {
    tableContent(computedPayload);
  }
};

// Shows the loading overlay until the table is ready
const isGenerating = ref(false);
const handleGenerate = async () => {
  if (isGenerating.value) return;
  isGenerating.value = true;
  try {
    await generateTable();
  } finally {
    isGenerating.value = false;
  }
};
const formatPercent = (val) => {
  if (val === 0 || val === '0' || !val) {
    return ''; // Returns a clean empty space if it's zero or empty
  }
  return `${val}%`;
};
const tableContent = (dataPayload) => {
  
  const { quarterCounts, quarterCounts2, metrics, first_sem_ave, second_sem_ave, year_ave } = dataPayload;

  scoreboardData.value.push(
    {
      particular: 'Dimension: Efficiency',
      isBold: true 
    },
    {
      particular: `Number of LGUs budgets reviewed within ${prescribedDay.value} calendar days (cd)`,
      q1_basis: quarterCounts['1'], q1_spms: '',
      q2_basis: quarterCounts['2'], q2_spms: '', 
      sem1_spms: '',
      q3_basis: quarterCounts['3'], q3_spms: '',
      q4_basis: quarterCounts['4'], q4_spms:'',
      sem2_spms: '', year_end_spms:'',
      allowEdit: true 
    },
    {
      particular: `Number LGUs budgets reviewed within and beyond ${prescribedDay.value} cd`,
      q1_basis: quarterCounts2['1'], q1_spms: '',
      q2_basis: quarterCounts2['2'], q2_spms: '',
      sem1_spms: '',
      q3_basis: quarterCounts2['3'], q3_spms: '',
      q4_basis: quarterCounts2['4'], q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on efficiency',
      isRating: true,
      q1_basis: formatPercent(metrics['1'].efficiency), q1_spms: metrics['1'].smp,
      q2_basis: formatPercent(metrics['2'].efficiency), q2_spms: metrics['2'].smp,
      sem1_spms: first_sem_ave,
      q3_basis: formatPercent(metrics['3'].efficiency), q3_spms: metrics['3'].smp,
      q4_basis: formatPercent(metrics['4'].efficiency), q4_spms: metrics['4'].smp,
      sem2_spms: second_sem_ave, 
      year_end_spms: year_ave,
      isBold: true
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'Dimension: Quality',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: 'Number of CSM Forms rated satisfactory or better',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Number of Survey Forms rated (all)',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on quality',
      q1_basis:'', q1_spms: '',
      q2_basis: '', q2_spms:'',
      sem1_spms:'',
      q3_basis: '', q3_spms:'',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'AVERAGE RATING',
      isBold: true,
      isLarge: true,
      allowEdit: true 
    }
  );
};

const tableContent2 = (dataPayload) => {
  const { quarterCounts, quarterCounts2, metrics, first_sem_ave, second_sem_ave, year_ave } = dataPayload;

  scoreboardData.value.push(
    {
      particular: 'As Technical Staff',
      isBold: true ,
      isItalic: true
    },
    {
      particular: 'Dimension: Efficiency',
      isBold: true 
    },
    {
      particular: `Number of LGUs budgets reviewed within ${prescribedDay.value} calendar days (cd)`,
      q1_basis: quarterCounts['1'], q1_spms: '',
      q2_basis: quarterCounts['2'], q2_spms: '', 
      sem1_spms: '',
      q3_basis: quarterCounts['3'], q3_spms: '',
      q4_basis: quarterCounts['4'], q4_spms:'',
      sem2_spms: '', year_end_spms:'',
      allowEdit: true 
    },
    {
      particular: `Number LGUs budgets reviewed within and beyond ${prescribedDay.value} cd`,
      q1_basis: quarterCounts2['1'], q1_spms: '',
      q2_basis: quarterCounts2['2'], q2_spms: '',
      sem1_spms: '',
      q3_basis: quarterCounts2['3'], q3_spms: '',
      q4_basis: quarterCounts2['4'], q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on efficiency',
      isRating: true,
      q1_basis: formatPercent(metrics['1'].efficiency), q1_spms: metrics['1'].smp,
      q2_basis: formatPercent(metrics['2'].efficiency), q2_spms: metrics['2'].smp,
      sem1_spms: first_sem_ave,
      q3_basis: formatPercent(metrics['3'].efficiency), q3_spms: metrics['3'].smp,
      q4_basis: formatPercent(metrics['4'].efficiency), q4_spms: metrics['4'].smp,
      sem2_spms: second_sem_ave, year_end_spms: year_ave,
      isBold: true
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'Dimension: Quality',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: 'Number of CSM Forms rated satisfactory or better',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Number of Survey Forms rated (all)',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on quality',
      q1_basis:'', q1_spms: '',
      q2_basis: '', q2_spms:'',
      sem1_spms:'',
      q3_basis: '', q3_spms:'',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'Average Rating (as Technical Staff)',
      isBold: true,
      isLarge: true,
      allowEdit: true 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
  );
};

const tableContent3 = (dataPayload) => {
  const { quarterCounts, quarterCounts2, metrics, first_sem_ave, second_sem_ave, year_ave } = dataPayload;

  scoreboardData.value.push(
    {
      particular: 'Review Function as ' + PMS_level.value + '',
      isBold: true ,
      isItalic: true
    },
    {
      particular: 'Dimension: Efficiency',
      isBold: true 
    },
    {
      particular: `Number of LGUs budgets reviewed within ${prescribedDay.value} calendar days (cd)`,
      q1_basis: quarterCounts['1'], q1_spms: '',
      q2_basis: quarterCounts['2'], q2_spms: '', 
      sem1_spms: '',
      q3_basis: quarterCounts['3'], q3_spms: '',
      q4_basis: quarterCounts['4'], q4_spms:'',
      sem2_spms: '', year_end_spms:'',
      allowEdit: true 
    },
    {
      particular: `Number LGUs budgets reviewed within and beyond ${prescribedDay.value} cd`,
      q1_basis: quarterCounts2['1'], q1_spms: '',
      q2_basis: quarterCounts2['2'], q2_spms: '',
      sem1_spms: '',
      q3_basis: quarterCounts2['3'], q3_spms: '',
      q4_basis: quarterCounts2['4'], q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on efficiency',
      isRating: true,
      q1_basis: formatPercent(metrics['1'].efficiency), q1_spms: metrics['1'].smp,
      q2_basis: formatPercent(metrics['2'].efficiency), q2_spms: metrics['2'].smp,
      sem1_spms: first_sem_ave,
      q3_basis: formatPercent(metrics['3'].efficiency), q3_spms: metrics['3'].smp,
      q4_basis: formatPercent(metrics['4'].efficiency), q4_spms: metrics['4'].smp,
      sem2_spms: second_sem_ave, year_end_spms: year_ave,
      isBold: true
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'Dimension: Quality',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: 'Number of CSM Forms rated satisfactory or better',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Number of Survey Forms rated (all)',
      q1_basis: '', q1_spms: '',
      q2_basis: '', q2_spms: '',
      sem1_spms: '',
      q3_basis: '', q3_spms: '',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      allowEdit: true 
    },
    {
      particular: 'Rating on quality',
      q1_basis:'', q1_spms: '',
      q2_basis: '', q2_spms:'',
      sem1_spms:'',
      q3_basis: '', q3_spms:'',
      q4_basis: '', q4_spms: '',
      sem2_spms: '', year_end_spms: '',
      isBold: true,
      allowEdit: true 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
   {
      particular: 'Average Rating (as ' + PMS_level.value + ')',
      isBold: true,
      isLarge: true,
      allowEdit: true 
    },
    {
      particular: '',
      customHeight: '20px' 
    },
    {
      particular: 'AVERAGE RATING',
      isBold: true,
      isLarge: true,
      allowEdit: true 
    }
  );
};
// Composition API implementation of the Search Filter
const filteredScoreboardData = computed(() => {
  if (!search.value) return scoreboardData.value;
  
  const query = search.value.toLowerCase();
  
  return scoreboardData.value.filter(row => {
    return Object.values(row).some(value => 
      String(value).toLowerCase().includes(query)
    );
  });
});
onMounted(async () => {
  await fetchLoggedInUser();
  await fetchIndividual();
  await fetchUserDivisionId();
  await fetchDivisionChief();
  await fetchARD();
  await fetchRD();
  await fetchYear();
});
</script>
<template>
  <AlertNotification :form-success-message="formAction.formSuccessMessage"
    :form-error-message="formAction.formErrorMessage"></AlertNotification>
  <v-container>  
    <GeneratingOverlay :show="isGenerating" />
<v-row align="center" class="mb-1">
  <PeriodModeSelector v-model:mode="periodMode" v-model:from="fromDate" v-model:to="toDate" />
</v-row>
<v-row v-if="periodMode === 'quarter'" align="center" no-gutters>
  <v-col cols="auto" class="pe-4">
    <v-checkbox 
      v-model="selectedQuarters" 
      value="1" 
      label="First Quarter" 
      hide-details 
      density="compact"
    ></v-checkbox>
  </v-col>
  
  <v-col cols="auto" class="pe-4">
    <v-checkbox 
      v-model="selectedQuarters" 
      value="2" 
      label="Second Quarter" 
      hide-details 
      density="compact"
    ></v-checkbox>
  </v-col>
  
  <v-col cols="auto" class="pe-4">
    <v-checkbox 
      v-model="selectedQuarters" 
      value="3" 
      label="Third Quarter" 
      hide-details 
      density="compact"
    ></v-checkbox>
  </v-col>
  
  <v-col cols="auto">
    <v-checkbox 
      v-model="selectedQuarters" 
      value="4" 
      label="Fourth Quarter" 
      hide-details 
      density="compact"
    ></v-checkbox>
  </v-col>
</v-row>
<v-row v-if="periodMode === 'quarter'">
    <v-col cols="auto">
      <v-select
            class="header-selector"
            :items="reportYear"
            item-title="name"
            item-value="id"
            label="Year"
            v-model="selectedYear"
          />
    </v-col>
</v-row>
<v-row  align="center" class="mt-2">
  <v-col cols="auto" class="pe-2">
    <v-btn
      class="my-1 header-button"
      prepend-icon="mdi-file-chart"
      @click="handleGenerate"
      :loading="isGenerating"
      color="green-darken-1"
    >
      Generate Table
    </v-btn>
  </v-col>
  <v-col cols="auto">
    <v-btn
      class="my-1 header-button"
      prepend-icon="mdi-printer"
      @click="printSection"
      color="blue-darken-1"
    >
      Download
    </v-btn>
  </v-col>
   <v-btn class="my-1 header-button"
             prepend-icon="mdi-printer" 
             color="success" 
             @click="handleExportToExcel">Export to Excel
          </v-btn>
</v-row>
  </v-container>
 <div id="printSection">
    <v-container>
        <v-row>
            <v-col>
                 <div><span class = "header-name">MONITORING TOOL 1: LGU BUDGET REVIEW</span></div>
                <div><span class = "header-title2">FOR THE PEROIOD COVERED <span id = "sel-quarter">{{ from_date }}</span> to <span id = "sel-quarter">{{ to_date }}</span><template v-if="!activeRange">, <span id="sel-year">{{ selectedYearName }}</span></template></span></div>
            </v-col>
        </v-row>
    </v-container>
        <div class="table-container">
      <table class="scoreboard-native-table">
  <thead>
    <tr>
      <th rowspan="2">PARTICULARS</th>
      <th colspan="2">1st Quarter</th>
      <th colspan="2">2nd Quarter</th>
      <th rowspan="2">1st Semester<br>SPMS Rating</th>
      <th colspan="2">3rd Quarter</th>
      <th colspan="2">4th Quarter</th>
      <th rowspan="2">2nd Semester<br>SPMS Rating</th>
      <th rowspan="2">Year-End<br>SPMS Rating</th>
    </tr>
    <tr>
      <th>Basis</th>
      <th>SMPs</th>
      <th>Basis</th>
      <th>SMPs</th>
      <th>Basis</th>
      <th>SMPs</th>
      <th>Basis</th>
      <th>SMPs</th>
    </tr>
  </thead>
  <tbody>
    <tr v-for="(row, index) in filteredScoreboardData" 
        :key="index"
        :style="{ height: row.customHeight }"
        :class="{ 'text-bold': row.isBold, 'text-large': row.isLarge, 'text-italic': row.isItalic }"> 
        
      <td :contenteditable="row.allowEdit" 
          @blur="row.particular = $event.target.innerText"
          class="text-left">
        {{ row.particular }}
      </td>

      <td :contenteditable="row.allowEdit" @blur="row.q1_basis = $event.target.innerText">
        {{ displayBasis(row, row.q1_basis) }}
      </td>
      <td :contenteditable="row.allowEdit" @blur="row.q1_spms = $event.target.innerText">
        {{ displaySmp(row, row.q1_spms) }}
      </td>

      <td :contenteditable="row.allowEdit" @blur="row.q2_basis = $event.target.innerText">
        {{ displayBasis(row, row.q2_basis) }}
      </td>
      <td :contenteditable="row.allowEdit" @blur="row.q2_spms = $event.target.innerText">
        {{ displaySmp(row, row.q2_spms) }}
      </td>

      <td :contenteditable="row.allowEdit" @blur="row.sem1_spms = $event.target.innerText">
        {{ displaySemester(row.sem1_spms) }}
      </td> 

      <td :contenteditable="row.allowEdit" @blur="row.q3_basis = $event.target.innerText">
        {{ displayBasis(row, row.q3_basis) }}
      </td>
      <td :contenteditable="row.allowEdit" @blur="row.q3_spms = $event.target.innerText">
        {{ displaySmp(row, row.q3_spms) }}
      </td>

      <td :contenteditable="row.allowEdit" @blur="row.q4_basis = $event.target.innerText">
        {{ displayBasis(row, row.q4_basis) }}
      </td>
      <td :contenteditable="row.allowEdit" @blur="row.q4_spms = $event.target.innerText">
        {{ displaySmp(row, row.q4_spms) }}
      </td>

      <td :contenteditable="row.allowEdit" @blur="row.sem2_spms = $event.target.innerText">
        {{ displaySemester(row.sem2_spms) }}
      </td> 

      <td :contenteditable="row.allowEdit" @blur="row.year_end_spms = $event.target.innerText">
        {{ displaySemester(row.year_end_spms) }}
      </td> 
    </tr>
  </tbody>
</table>
    </div>
        <v-container fluid class="signatory-container print-container">
        <v-row class="print-row">
          <v-col class="individual-one">
            <div class="signatory-block"><strong>Prepared by:</strong></div>
            <div class="signatory-name">{{ individual_name }}</div>
            <div>{{ PMS_level }}</div>
          </v-col>
          <v-col class="individual-two">
            <div class="signatory-block"><strong>Reviewed by:</strong></div>
            <div class="signatory-name">{{ divisionChief }}</div>
            <div>Division Chief</div>
          </v-col>
          <v-col class="individual-three">
              <div class="signatory-block"><strong>Approved by:</strong></div>
            <div class="signatory-name">{{ ARD_name }}</div>
            <div>{{ ARD_pos }}</div>
          </v-col>
          <v-col class="individual-four">
            <div class="signatory-block"><strong></strong></div>
            <div class="signatory-name">{{ RD_name }}<span>, {{ ExtensionName }}</span></div>
            <div>{{ RD_pos }}</div>
          </v-col>
        </v-row>
        </v-container>
    </div>
  <!-- Add Dialog -->
  <v-dialog v-model="dialog" max-width="500px">
      <v-card 
          prepend-icon="mdi-account-multiple-plus" 
          title=" Add Scoreboard Record"
          class ="pt-3"
          subtitle="Please select a user category to add a scoreboard record. ">
          <v-container class="d-flex justify-center ">
          <v-row justify="center" dense style="max-width: 400px;">
            <v-col cols="6">
              <v-btn color="blue-darken-4" block to="/add-scoreboard-fad">
                FAD
              </v-btn>
            </v-col>
            <v-col cols="6">
              <v-btn class="mb-6" color="red-darken-4" block to="/add-scoreboard">
                Technical
              </v-btn>
            </v-col>
          </v-row>
        </v-container>
        <v-divider></v-divider>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn class="mr-5 my-2" text="Close" variant="plain" prepend-icon="mdi-close" @click="dialog = false"></v-btn>
        </v-card-actions>
      </v-card>
     </v-dialog>

  <ConfirmDialog v-model:is-dialog-visible="isDialogVisible"
    text="Are you sure you want to delete scoreboard record?" title="Delete Scoreboard"
    @confirm="onConfirmDelete"></ConfirmDialog>
</template>