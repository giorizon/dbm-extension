<script setup>
import { useTableSearch } from '@/composables/useTableSearch';
import { ref, onMounted } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase';
import '@/assets/dashboard.css';
import DmsOverview from '@/components/common/DmsOverview.vue';
import ArchiveRequestButton from './ArchiveRequestButton.vue';


const userUUID = ref(null);
const scoreboardData = ref([]);
const loading = ref(true);
const tdId = ref(null);

// ✅ Fetch the logged-in user
const fetchLoggedInUser = async () => {
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError) {
    console.error("❌ Error fetching user:", userError);
    return;
  }

  userUUID.value = userData?.user?.id;
  console.log("✅ User UUID:", userUUID.value);

  // ✅ Now query your `technical_division_user` table using the user UUID
  if (userUUID.value) {
    const { data: tdData, error: tdError } = await supabase
      .from('technical_division_user')
      .select('td_id')
      .eq('user_id', userUUID.value)
      .single(); // Use .single() if you're expecting exactly one match

    if (tdError) {
      console.error("❌ Error fetching td_id:", tdError);
      return;
    }

    tdId.value = tdData?.td_id;
    console.log("✅ Retrieved td_id:", tdId.value);

    await fetchScoreboardData();
  }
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
const fetchScoreboardData = async () => {
  loading.value = true;

  try {
    const { data, error } = await supabase
      .from('technical_individual_monitor')
      .select('*')
      .eq('owner_id', userUUID.value) // ✅ Filter by current user
      .eq('status', 'Pending')
    if (error) {
      console.error("❌ Error fetching scoreboard data:", error);
      return;
    }

    scoreboardData.value = data.map(row => ({
      dms_reference_number: row.dms_reference_number,
      date_received: formatDate(row.date_received),
      name: row.name,
      status: row.status,
      agency_name: row.agency_name,
      process_id: row.process_id, 
      scoreboard_id: row.scoreboard_id,
      level: row.level,           // Add this if needed
       from_id: row.from_id  ,
       division_id: row.division_id
    }));

    console.log("✅ Filtered scoreboardData:", JSON.stringify(scoreboardData.value, null, 2));
  } catch (err) {
    console.error("❌ Unexpected error fetching scoreboard data:", err);
  } finally {
    loading.value = false;
  }
};

console.log(scoreboardData.value);
import { useRouter } from 'vue-router';

const router = useRouter();

const goToAddScoreboard = (item) => {
 
  router.push({
    path: '/add-scoreboard-division',
    query: {
      dms_reference_number: item.dms_reference_number,
      date_received: item.date_received,
      agency_name: item.agency_name,
      scoreboard_id: item.scoreboard_id,
      process_id: item.process_id
    }
  });
};


onMounted(async () => {
  await fetchLoggedInUser();
  await fetchScoreboardData();
});

// Search boxes
const { search, filtered: filteredRows } = useTableSearch(scoreboardData, [
  'dms_reference_number', 'date_received', 'name', 'agency_name',
]);
</script>
<template>
 <v-card-text>
    <DmsOverview title="My DMS Overview" :sources="['technical']" mine class="mb-6" />

       <v-row>
        <v-col>
            <v-container>
                <v-card>
                <v-card-title>Pending DMS:</v-card-title>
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
                    <th>Date Received</th>
                    <th>Name</th>
                    <th>Agency</th>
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
                    <td>{{ item.date_received }}</td>
                    <td>{{ item.name }}</td>
                    <td>{{ item.agency_name }}</td>
                    <td>
                      <div class="d-flex align-center ga-2">
                        <v-btn
                          color="primary"
                          size="small"
                          @click="goToAddScoreboard(item)"
                        >
                          Accept
                        </v-btn>
                        <ArchiveRequestButton
                          :scoreboard-id="item.scoreboard_id"
                          :dms-reference-number="item.dms_reference_number"
                        />
                        <ArchiveRequestButton
                          type="Delete"
                          :scoreboard-id="item.scoreboard_id"
                          :dms-reference-number="item.dms_reference_number"
                        />
                      </div>
                    </td>
                  </tr>
                </template>
              </v-data-table>
                </v-card-text>
                <!-- Senior Modal -->
               

                  <!-- Supervising Modal -->
            
                  <!-- Individual Modal -->
          
                  
                </v-card>
            </v-container>
        </v-col>
       
      </v-row>
    </v-card-text>
</template>