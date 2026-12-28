<script setup>
import { useTableSearch } from '@/composables/useTableSearch';
import { ref, onMounted } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase'
import {
 fetchSupportServices,
 fetchPendingFad
} from '@/utils/dashboardScript';
import '@/assets/dashboard.css';
import DmsOverview from '@/components/common/DmsOverview.vue';
const userUUID = ref(null);
const InternalReportData = ref([]);
const ExternalReportData = ref([]);
const CitizenCharterData = ref([]);
const SupportServicesData = ref([]);
const PendingFadData = ref([]);
const loading = ref(true);
const fadtransactiontype = ref('');
//const tdId = ref(null);
import { useRouter } from 'vue-router';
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
onMounted(async () => {
  await fetchLoggedInUser();
  await fetchInternalReport();
  await fetchExternalReport ();
  await fetchCitizenCharterReport();
  await fetchSS();
  await fetchUserPendingFad();
});

// Search boxes
const { search, filtered: filteredRows } = useTableSearch(PendingFadData, [
  'dms_reference_number', 'report', 'date_received', 'report_source',
]);
</script>
<template>
 <v-card-text>
    <DmsOverview title="My DMS Overview" :sources="['fad']" mine class="mb-6" />

       <v-row>
        <v-col>
          
        </v-col>
      </v-row>
      <v-row>
            <v-container>
              <v-card>
                <v-card-title>Pending Processes:</v-card-title>
                <v-card-text>
                  <v-text-field
                    v-model="search"
                    label="Search"
                    prepend-inner-icon="mdi-magnify"
                    variant="outlined"
                    density="compact"
                    max-width="360"
                    class="mb-3"
                    clearable
                    hide-details
                  />
                  <v-data-table :items="filteredRows" class="elevation-1">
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
                     
                      <tr v-if="!items.length">
                        <td colspan="5" class="text-center">
                          {{ search ? 'No matching transactions.' : 'No data available' }}
                        </td>
                      </tr>
                      <tr v-for="item in items" :key="item.process_id">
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
</template>