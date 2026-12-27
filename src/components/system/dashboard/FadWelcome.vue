<script setup>
import { ref, onMounted } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase'
import {
 fetchSupportServices,
 fetchPendingFad,
 fetchUserPosition,
 approvalHeaders,
 fetchApprovalList,
  insertFadProcess,
  insertFadCategory
} from '@/utils/dashboardScript';
import '@/assets/dashboard.css';
import DmsOverview from '@/components/common/DmsOverview.vue';
const headers = approvalHeaders
const items = ref([])
//const loading = ref(false)
const successDialog = ref(false);
const userUUID = ref(null);
const overview = ref(null);
const InternalReportData = ref([]);
const ExternalReportData = ref([]);
const CitizenCharterData = ref([]);
const SupportServicesData = ref([]);
const PendingFadData = ref([]);
const loading = ref(true);
const posName = ref('');
const fadtransactiontype = ref('');
const dialogFAD = ref(false)
const selected = ref([]) // Holds selected row objects
const isBatchProcessing = ref(false)
//const tdId = ref(null);
import { useRouter } from 'vue-router';
import { useBusy, moveStep } from '@/utils/processGuard'

const { busy, once } = useBusy()

const router = useRouter();
// ✅ Fetch the logged-in user
const fetchLoggedInUser = async () => {
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError) {
    console.error("❌ Error fetching user:", userError);
    return;
  }

  userUUID.value = userData?.user?.id;
  console.log("✅ User UUID:", userUUID.value);
};
const formatDate = (timestamp) => {
  if (!timestamp) return "N/A"; // Handle empty cases

  const date = new Date(timestamp);

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(date);
};

// ✅ Fetch scoreboard data from Supabase
const fetchSS = async () => {
  const result = await fetchSupportServices(userUUID.value);
  console.log("👉 Current Rows fetched from Supabase:", result);
  
  SupportServicesData.value = result || []; 
};
const fetchUserPendingFad = async () => {
  const result = await fetchPendingFad(userUUID.value);
  console.log("👉 Current Rows fetched from Supabase:", result);
  
  //PendingFadData.value = result || []; 

  PendingFadData.value = result.map(row => ({
      dms_reference_number: row.dms_reference_number,
      date_received: formatDate(row.date_received),
      dms_title: row.dms_title,
      report: row.report,
      report_source: row.report_source,
      status: row.status,
      sub_unit: row.sub_unit,
      owner_id: row.owner_id,
      scoreboard_id: row.scoreboard_id,
      process_id: row.process_id
    }));

};
const fetchInternalReport = async () => {
  loading.value = true;

  try {
    const { data, error } = await supabase
      .from('fad_internal_pending')
      .select('*')
      .eq('owner_id', userUUID.value); 
    if (error) {
      console.error("❌ Error fetching scoreboard data:", error);
      return;
    }

    InternalReportData.value = data.map(row => ({
      dms_reference_number: row.dms_reference_number,
      date_received: formatDate(row.date_received),
      report: row.report,
      status: row.status,
      sub_unit: row.sub_unit,
      owner_id: row.owner_id,
      scoreboard_id: row.scoreboard_id,
      process_id: row.process_id
    }));

    console.log("Owner ID:", InternalReportData);
  } catch (err) {
    console.error("❌ Unexpected error fetching Internal Report data:", err);
  } finally {
    loading.value = false;
  }
};

const fetchExternalReport = async () => {
  loading.value = true;

  try {
    const { data, error } = await supabase
      .from('fad_external_pending')
      .select('*')
      .eq('owner_id', userUUID.value); // ✅ Filter by current user

    if (error) {
      console.error("❌ Error fetching external data:", error);
      return;
    }

    ExternalReportData.value = data.map(row => ({
      dms_reference_number: row.dms_reference_number,
      date_received: formatDate(row.date_received),
      report: row.report,
      status: row.status,
      sub_unit: row.sub_unit,
      owner_id: row.owner_id,
      scoreboard_id: row.scoreboard_id,
       process_id: row.process_id
    }));

    console.log("✅ Filtered External data:", JSON.stringify(ExternalReportData.value, null, 2));
  } catch (err) {
    console.error("❌ Unexpected error fetching Eternal Report:", err);
  } finally {
    loading.value = false;
  }
};
const fetchCitizenCharterReport = async () => {
  loading.value = true;

  try {
    const { data, error } = await supabase
      .from('fad_citizen_charter_pending')
      .select('*')
      .eq('owner_id', userUUID.value); // ✅ Filter by current user

    if (error) {
      console.error("❌ Error fetching external data:", error);
      return;
    }

    CitizenCharterData.value = data.map(row => ({
      dms_reference_number: row.dms_reference_number,
      date_received: formatDate(row.date_received),
      report: row.report,
      status: row.status,
      sub_unit: row.sub_unit,
      owner_id: row.owner_id,
      scoreboard_id: row.scoreboard_id,
      process_id: row.process_id
    }));

    console.log("✅ Filtered citizen charter data:", JSON.stringify(CitizenCharterData.value, null, 2));
  } catch (err) {
    console.error("❌ Unexpected error fetching Eternal Report:", err);
  } finally {
    loading.value = false;
  }
};

/*
const goToAddScoreboardFADinternal = (item) => {
 
  router.push({
    path: '/add-scoreboard-fad-internal',
    query: {
      dms_reference_number: item.dms_reference_number,
      date_received: item.date_received,
      report: item.report,
      sub_unit: item.sub_unit,
      scoreboard_id: item.scoreboard_id,
      process_id: item.process_id
    }
  });
};
const goToAddScoreboardFADexternal = (item) => {
 
  router.push({
    path: '/add-scoreboard-fad-external',
    query: {
      dms_reference_number: item.dms_reference_number,
      date_received: item.date_received,
      report: item.report,
      sub_unit: item.sub_unit,
      scoreboard_id: item.scoreboard_id,
      process_id: item.process_id
    }
  });
};
const goToAddScoreboardFADcitizencharter = (item) => {
 
  router.push({
    path: '/add-scoreboard-fad-citizen-charter',
    query: {
      dms_reference_number: item.dms_reference_number,
      date_received: item.date_received,
      report: item.report,
      sub_unit: item.sub_unit,
      scoreboard_id: item.scoreboard_id,
      process_id: item.process_id
    }
  });
};
 */
const goToAddScoreboard = (item) => {
  
  if(item.report_source=='Internal Report'){
     fadtransactiontype.value =  '/add-scoreboard-fad-internal'    
  }
  else if(item.report_source=='External Report'){
      fadtransactiontype.value =  '/add-scoreboard-fad-external'    
  }
  else if(item.report_source=='Citizens Charter Report'){
      fadtransactiontype.value =  '/add-scoreboard-fad-citizen-charter'    
  }
  else if(item.report_source=='Support Services Report'){
      fadtransactiontype.value =  '/add-scoreboard-fad-support-services'    
  }
  else if(item.report_source=='External/Internal Report'){
      fadtransactiontype.value =  '/add-scoreboard-fad-external-internal'    
  }
  else if(item.report_source=='Other Administrative Commitment Report'){
      fadtransactiontype.value =  '/add-scoreboard-fad-administrative-commitment'    
  }
  router.push({
    path: fadtransactiontype.value,
    query: {
      dms_reference_number: item.dms_reference_number,
      date_received: item.date_received,
      report: `${item.report}`, 
      sub_unit: item.sub_unit,
      scoreboard_id: item.scoreboard_id,
      process_id: item.process_id
    }
  });
};
const loadData = async () => {
 
  loading.value = true
  items.value = await fetchApprovalList(posName.value)
  loading.value = false
}
const loadPosition = async () => {
  const positionData = await fetchUserPosition(userUUID.value)
  
  if (positionData) {
    posName.value = positionData.position_name
  }
}
// Marks the approval as done (only if it is still waiting), then creates the process rows
const approve = (rowData) =>
  moveStep(supabase, {
    table: 'scoreboard_receiving_fad',
    match: { id: rowData.id },
    column: 'remark',
    from: ['Approval_Needed', 'Approval_Needed_CAO', 'Approval_Needed_SAO'],
    changes: { remark: 'Pending' },
    next: () => insertFadProcess(rowData),
    extras: [{ label: 'transaction category', run: () => insertFadCategory(rowData) }]
  })

const handleSelectRow = once(async (rowData) => {
  try {
    await approve(rowData)
    successDialog.value = true
  } catch (err) {
    console.error('Approval failed:', err)
    alert(err.message)
  }
  selected.value = []
  await loadData() // so an approved item cannot be approved again
  overview.value?.reload() // approvals can change the counts
  dialogFAD.value = false
})
function reloadPage() {
  window.location.reload();
}
const handleBatchApprove = once(async () => {
  if (selected.value.length === 0) return

  isBatchProcessing.value = true
  const errors = []
  for (const rowData of selected.value) {
    try {
      await approve(rowData)
    } catch (err) {
      console.error(`Failed to approve record ID: ${rowData.id}`, err)
      errors.push(`${rowData.dms_reference_number}: ${err.message}`)
    }
  }
  selected.value = []
  await loadData()
  overview.value?.reload()
  isBatchProcessing.value = false

  if (errors.length) {
    alert(`Some items failed to process:\n${errors.join('\n')}`)
  } else {
    dialogFAD.value = false
    successDialog.value = true
  }
})
onMounted(async () => {
  await fetchLoggedInUser();
  await fetchInternalReport();
  await fetchExternalReport ();
  await fetchCitizenCharterReport();
  await fetchSS();
  await fetchUserPendingFad();
  await loadPosition();
  await loadData();
});

</script>
<template>
 <v-card-text>
    <DmsOverview ref="overview" title="My DMS Overview" :sources="['fad']" mine class="mb-6" />

       <v-row>
        <v-col>
          
        </v-col>
      </v-row>
      <v-row>
        <v-btn 
                    v-if="['CAO', 'SAO', 'CAO_test', 'SAO_test'].includes(posName)" 
                    class="mb-6" 
                    color="red-darken-2"
                    @click="dialogFAD = true"
                  >
                    For Approval Processes
                  </v-btn>
            <v-container>
              <v-card>
                <v-card-title>Pending Processes:</v-card-title>
                <v-card-text>
                  <v-data-table :items="PendingFadData" class="elevation-1">
                    <template v-slot:headers>
                      <tr>
                        <th>DMS Reference Number</th>
                        <th>Report</th>
                        <th>Date Received</th>
                        <th>Transaction Type</th>
                        <th>Action</th>
                      </tr>
                    </template>

                    <template v-slot:body="{ items }">
                     
                      <tr v-for="item in items" :key="item.dms_reference_number">
                        <td>{{ item.dms_reference_number }}</td>
                        <td>{{ item.report }}</td>
                        <td>{{ item.date_received }}</td>
                        <td>{{ item.report_source }}</td>
                        <td>
                          <v-btn 
                            color="primary" 
                            size="small" 
                            @click="goToAddScoreboard(item)"
                          >
                            Accept
                          </v-btn>
                        </td>
                      </tr>
                    </template>
                  </v-data-table>
                </v-card-text>
              </v-card>
            </v-container>
      </v-row>
    </v-card-text>
    <!-- for DataTable Dialog -->
  <v-dialog v-model="dialogFAD" max-width="800px">
  <v-card flat border>
    <v-card-title class="d-flex align-center">
      <span>Pending Approvals</span>
      <v-spacer></v-spacer>

      <!-- Bulk Approval Button (Visible when 1+ rows are selected) -->
      <v-btn
        v-if="selected.length > 0"
        color="success"
        class="mr-2"
        size="small"
        prepend-icon="mdi-check-all"
        :loading="isBatchProcessing"
        @click="handleBatchApprove"
        :disabled="busy"
      >
        Approve Selected ({{ selected.length }})
      </v-btn>

      <!-- Refresh Button -->
      <v-btn icon="mdi-refresh" variant="text" @click="loadData"></v-btn>
    </v-card-title>

    <v-data-table
      v-model="selected"
      show-select
      return-object
      item-value="id"
      :headers="headers"
      :items="items"
      :loading="loading || isBatchProcessing"
      loading-text="Loading approval requests..."
      no-data-text="No pending approvals found."
      class="elevation-0"
    >
      <template #item.date_received="{ value }">
        {{ formatDate(value) }}
      </template>

      <template #item.remark="{ value }">
        <v-chip color="warning" size="small" variant="tonal">
          {{ value }}
        </v-chip>
      </template>

      <!-- Single Row Action -->
      <template #item.actions="{ item }">
        <v-btn 
          size="small" 
          color="blue-darken-4" 
          variant="outlined" 
          @click="handleSelectRow(item)"
          :disabled="busy"
        >
          Approve
        </v-btn>
      </template>
    </v-data-table>
  </v-card>

  <v-divider></v-divider>
  <v-card-actions>
    <v-spacer></v-spacer>
    <v-btn class="mr-5 my-2" text="Close" variant="plain" prepend-icon="mdi-close" @click="dialogFAD = false"></v-btn>
  </v-card-actions>
</v-dialog>
  <v-dialog v-model="successDialog" width="400">
        <v-card color="" class="pa-4">
          <v-card-title class="text-h6 text-green-darken-3">
            <v-icon left color="green-darken-2" class="mr-2">mdi-check-circle</v-icon>
            Successful
          </v-card-title>
          <v-card-text class="text-body-1">
            The process was successfully approved
          </v-card-text>
          <v-card-actions class="justify-end">
            <v-btn color="green-darken-2" variant="elevated" @click="reloadPage">
              OK
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
</template>