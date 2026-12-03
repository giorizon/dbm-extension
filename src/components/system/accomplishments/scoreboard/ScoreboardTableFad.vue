<script setup>
import { ref, onMounted, watch } from "vue";
import ConfirmDialog from "@/components/common/ConfirmDialog.vue";
import AlertNotification from "@/components/common/AlertNotification.vue";
import DeleteSuccessDialog from "@/components/common/DeleteSuccessDialog.vue";
import DeleteErrorDialog from "@/components/common/DeleteErrorDialog.vue";
import supabase from '@/components/system/accomplishments/scoreboard/supabase'
import { useScoreboardTable } from "@/composables/scoreboard/scoreboardTable";
import { useScoreboardLogic } from './scoreboardLogic.js'
import { scoreboardUpdateFad } from './scoreboardupdatefad.js'
import { parse, format } from 'date-fns'
import { useRouter } from 'vue-router';
const router = useRouter();
const {
  fetchLoggedInUser: logicFetchLoggedInUser,

}= useScoreboardLogic();

const isDialogVisible = ref(false)
const recordToDelete = ref(null)

const deleteSuccessDialog = ref(false)
const deleteErrorDialog = ref(false)
const deleteErrorMessage = ref("")

const { formAction } = useScoreboardTable();
const userUUID = ref(null);
const userRole = ref(null);
const search = ref("");
const scoreboardData = ref([]);
const showDialog4 = ref(false);
const isEditable = ref(false) 
const isEditable2 = ref(false) 
const isEditable2others = ref(false) 
const transactionList = ref([]); 
const subtypeList = ref([]); 
const supportservices = ref([]);
const supportservicesitems = ref([]);
const fadSubUnits = ref([]); 
const processOwners = ref([]);
const transactioncheckerFlag = ref(0); 
const servicecheckerFlag = ref(0); 

const DateForwarded_FAD = ref('');
const TimeForwarded_FAD = ref('');
const transactionID = ref(null);
const ssID = ref(null);
const ssItems = ref(null);
const subunitId2 = ref(null);
const assigntoId = ref(null);
const others = ref('');
const DowntimeType = ref('');

const processId = ref(null);
const processId2 = ref(null);
const scoreboardId = ref(null);
const downtimeValue = ref(null);
const downtimeRemark = ref(null);
const successDialog = ref(false);


const selectedTimeForwarded = ref(format(new Date(), 'HH:mm'))


const showFADTable = ref(true);
const formatDate = (timestamp) => {
  if (!timestamp) return "N/A"; // Handle empty cases

  const date = new Date(timestamp);

  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(date);
};

const updateFAD = async () => {
  const result = await scoreboardUpdateFad({
    userUUID: userUUID.value,
    process_id: processId.value,
    process_id2: processId2.value,
    scoreboard_id: scoreboardId.value,
    downtime_value: downtimeValue.value,
    downtime_remark: downtimeRemark.value,
    downtime_type: DowntimeType.value,
    datepart: DateForwarded_FAD.value,
    timepart: TimeForwarded_FAD.value,
    assignto_id: assigntoId.value,
    sub_unit_id: subunitId2.value
  })
  if (result.success) {
    console.log("✅ Update successful")
    successDialog.value = true;
    router.push('/scoreboard');
  } else {
    console.error("❌ Update failed", result.error)
  }
};

function reloadPage() {
  window.location.reload();
}

watch(isEditable, (newVal) => {
  transactioncheckerFlag.value = newVal ? 1 : 0;
});

watch(isEditable2, (newVal) => {
  servicecheckerFlag.value = newVal ? 1 : 0;
});
const fetchTransactionTypes = async () => {
  try {
    const { data, error } = await supabase
      .from('type_of_transactions_fad')
      .select('id, name');

    if (error) {
      console.error('Error fetching transactions:', error);
      return;
    }

    // Map the fetched data
    transactionList.value = data.map(item => ({
      id: item.id,
      transaction_name: item.name, // Display name
    }));

  } catch (err) {
    console.error('Unexpected error fetching transaction types:', err);
  }
};
const fetchSubTypes = async () => {
  if (!transactionID.value) {
    subtypeList.value = []; // Clear sub-type list if no transaction selected
    return;
  }

  let tableName = '';

  if (transactionID.value === 1) {
    tableName = 'citizen_charter';
    
  } else if (transactionID.value === 2) {
    tableName = 'internal_reports';
  } else if (transactionID.value === 3) {
    tableName = 'external_reports';
  } else {
    subtypeList.value = []; // No valid transaction type selected
    return;
  }
  try {
    const { data, error } = await supabase
      .from(tableName)
      .select('id, name'); // Fetch sub-types

    if (error) {
      console.error(`Error fetching ${tableName}:`, error);
      return;
    }

    subtypeList.value = data.map(item => ({
      id: item.id,
      subtype: item.name,
    }));

  } catch (err) {
    console.error(`Unexpected error fetching ${tableName}:`, err);
  }
};
//Fetching support services
const fetchSupportServices = async () => {

  try {
    const { data, error } = await supabase
      .from('support_services')
      .select('id, name');

    if (error) {
      alert('Error fetching Support Servics:', error);
      return;
    }
    console.log("Support Services result:", data); // 
    // Map the fetched data
    supportservices.value = data.map(item => ({
      id: item.id,
      support_services: item.name,
    }));

  } catch (err) {
    console.error('Unexpected error fetching transaction types:', err);
  }
};
const fetchProcessOwners = async () => {
  let subunitID = subunitId2.value;
  console.log("Selected FAD Sub Units:", subunitID);
  try {
    const { data, error } = await supabase
      .from('view_fad_process_owner')
      .select('*')
      .eq('sub_unit_id',subunitID )
    console.log('Fetched process owner data:', data);
    if (error) {
      console.error('Error fetching process owners:', error);
      return;
    }

    processOwners.value = data.map(user => {
      console.log('user_id:', user.user_id); // 👈 Logs the UUID
      return {
        id: user.id,
        name: `${user.pos} - ${user.firstname} ${user.lastname}`.trim()
      };
    });

  } catch (err) {
    console.error('Unexpected error fetching process owners:', err);
  }
};
watch(() => subunitId2.value, fetchProcessOwners);
const type_of_downtime = ref([])
  // Fetch Type of Transactions from Supabase
const fetchTypeOfDowntime = async () => {
    try {
     
      const { data, error } = await supabase.from('type_of_downtime').select('id, name')
      if (error) {
        console.error('Error fetching Type of Downtime:', error)
        return
      }
      type_of_downtime.value = data.map(item => ({
        title: item.name,
        value: item.id
      }))
      console.log("Fetched Downtime Types:", data);
    } catch (err) {
      console.error('Unexpected error fetching Type of downtime:', err)
    }
  } 
const fetchSupportServicesItems = async () => {
  if (!ssID.value) {
    subtypeList.value = []; // Clear sub-type list if no transaction selected
    return;
  }
  console.log("Support Services ID", ssID.value);
  try {
    const { data, error } = await supabase
      .from('support_services_items')
      .select('id, name')
      .eq('ss_id',ssID.value );

    if (error) {
      console.error('Error fetching  support_services_items:', error);
      return;
    }
    console.log('Raw data from support_services_items:', data);
    supportservicesitems.value = data.map(item => ({
      id: item.id,
      support_services_items: item.name,
    }));

  } catch (err) {
    console.error('Unexpected error fetchingsupport_services_items:', err);
  }
};
const fetchFADSubUnits = async () => {
  try {
    const { data, error } = await supabase
      .from('fad_sub_units')
      .select('id, name'); 

    if (error) {
      console.error('Error fetching FAD Sub Units:', error);
      return;
    }

    console.log("FAD Sub Units Data:", data); // ✅ Log fetched data

    fadSubUnits.value = data.map(item => ({
      id: item.id,
      name: item.name, // Display name
    }));

  } catch (err) {
    console.error('Unexpected error fetching FAD Sub Units:', err);
  }
};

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
    try{
      const { data: profileData, error: profileError } = await supabase
      .from('user_profile_role')
      .select('user_role') // or 'user_role', depending on your schema
      .eq('user_id', userUUID.value)
      .single();

   if (profileError) {
      console.error("❌ Error fetching user role:", profileError);
      return;
    }
    userRole.value = profileData.user_role;
    console.log("✅ User role:", userRole.value);

     await fetchScoreboardDataBasedOnRole(); 
    }catch (err) {
       console.error("❌ Unexpected error fetching scoreboard data:", err); 
    }
  }
};
const parseLocalTimestamp = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;

  const cleanString = String(value)
    .replace('T', ' ')
    .slice(0, 19);

  const parsed = parse(cleanString, 'yyyy-MM-dd HH:mm:ss', new Date());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const fetchScoreboardDataBasedOnRole = async () => {
  try {
    let query;

      showFADTable.value = true;

      query = supabase
      .from('scoreboard_monitor_fad')
      .select('*')
      .eq('owner_id', userUUID.value)
      .neq('status','Pending')
      .order('date_forwarded', { ascending: false })
    
    const { data, error } = await query;

    if (error) {
      console.error(`❌ Error fetching data from :`, error);
      return;
    }
    
    scoreboardData.value = data.map(row => {
          const parsedForwarded = parseLocalTimestamp(row.date_forwarded);
          const parsedReceived = parseLocalTimestamp(row.date_received);
         return {
          dms_reference_number: row.dms_reference_number ?? '—',
          date_received: parsedForwarded ? formatDate(parsedForwarded) : null,
          date_received_timestamp: parsedReceived,
          date_forwarded_timestamp: parsedForwarded,
          sub_unit: row.sub_unit ?? '—',
          sub_unit_id: row.sub_unit_id ?? '—',
          status: row.status2 ?? '—',
          process_id: row.process_id ?? null,
          assignto_name: row.name ?? null,
          assignto_id: row.assignto_id ?? null,
          owner_id: row.owner_id ?? null, 
          scoreboard_id: row.scoreboard_id ?? null,
          downtime_value: row.downtime_value ?? null,
          downtime_remark: row.downtime_remark ?? null,
          downtime_type: row.downtime_type ?? null,
          process_id2: row.process_id2 ?? null,
        };
    });
  } catch (err) {
    console.error('❌ Unexpected error:', err);
  }
}

const display_others = async () => {
 
  const selectedId = ssItems.value;
  const selectedItem = supportservicesitems.value.find( item => item.id === selectedId
);
  console.log("item name:",  selectedItem.support_services_items);
 
  if( selectedItem.support_services_items==='Others')
  {
     isEditable2others.value = true;
  }
  else{
     isEditable2others.value = false;
     others.value = "";
  }
}
watch(() => ssItems.value, display_others);

const updateScoreboardFAD2 = async (item) => {
  showDialog4.value = true;
  fetchProcessOwners();
  assigntoId.value = item.assignto_id;

  const forwardedDate = item.date_forwarded_timestamp;
  DateForwarded_FAD.value = forwardedDate;
  TimeForwarded_FAD.value = forwardedDate ? format(forwardedDate, 'HH:mm') : '';

  subunitId2.value = item.sub_unit_id;
  processId.value = item.process_id;
  processId2.value = item.process_id2;
  scoreboardId.value = item.scoreboard_id;
  downtimeRemark.value = item.downtime_remark;
  downtimeValue.value = item.downtime_value;
  DowntimeType.value = item.downtime_type;
};
const archivedFAD = async (item) => {
  recordToDelete.value = item
  isDialogVisible.value = true
}

const onConfirmDelete = async () => {
  alert(recordToDelete.value);
  const idToArchive = recordToDelete.value

  // Normalize in case an object is ever passed instead of a primitive ID
  const cleanId =
    idToArchive && typeof idToArchive === 'object'
      ? (idToArchive.id ?? idToArchive.scoreboard_id ?? null)
      : idToArchive

  if (!cleanId) {
    console.error('No valid ID provided to archive record.')
    isDialogVisible.value = false
    return
  }
  alert(cleanId);
  try {
    // 1. Update status in scoreboard_fad_process
    const { error: processError } = await supabase
      .from('scoreboard_fad_process')
      .update({ status: 'Archived' })
      .eq('scoreboard_id', cleanId)

    if (processError) throw processError

    // 2. Update status in scoreboard_receiving_fad
    const { error: receivingError } = await supabase
      .from('scoreboard_receiving_fad')
      .update({ remark: 'Archived' })
      .eq('id', cleanId)

    if (receivingError) throw receivingError

    isDialogVisible.value = false
    recordToDelete.value = null

  } catch (err) {
    console.error('❌ Error archiving scoreboard record:', err)
  }
  isDialogVisible.value = false
}
watch(() => transactionID.value, fetchSubTypes);
watch(() => ssID.value, fetchSupportServicesItems);
onMounted(async () => {
  selectedTimeForwarded.value = format(new Date(), 'HH:mm')
  await fetchLoggedInUser(); 
  await fetchTypeOfDowntime();
  await logicFetchLoggedInUser();  
  await fetchTransactionTypes();
  await fetchSupportServices();
  await fetchFADSubUnits();
});
</script>

<template>
  <AlertNotification :form-success-message="formAction.formSuccessMessage"
    :form-error-message="formAction.formErrorMessage"></AlertNotification>
 
  <v-text-field
    v-model="search"
    label="Search"
    prepend-icon="mdi-magnify"
    clearable
    hide-details
    class="mb-4"
  />

 
  <v-data-table :items="scoreboardData"   :search="search" class="elevation-1" v-if="showFADTable">
                <template v-slot:headers>
                  <tr>
                    <th>DMS Reference Number</th>
                    <th>Date Forwarded</th>
                    <th>Sub Unit</th>
                    <th>Assigned to</th>
                    <th>Status</th>
                    <th style = "text-align: center;" colspan ="2">Action</th>
                  </tr>
                </template>
                <template v-slot:body="{ items }">
                  <tr v-for="item in items" :key="item.dms_reference_number">
                    <td>{{ item.dms_reference_number }}</td>
                    <td>{{ item.date_received }}</td>
                    <td>{{ item.sub_unit }}</td>
                    <td>{{ item.assignto_name }}</td>
                     <td>{{ item.status }}</td>
                    <td>
                    <v-btn
                      v-if="item.status?.toLowerCase() === 'pending'"
                      color="lime-darken-1"
                      class="mr-2"
                      size="small"
                      @click="updateScoreboardFAD2(item)"
                    >
                      <v-icon left>mdi-pencil</v-icon>
                      Edit
                    </v-btn>
                      <v-btn
                      v-if="item.status?.toLowerCase() === 'pending'"
                      color="red-darken-1"
                      class="mr-2"
                      size="small"
                      @click="archivedFAD(item)"
                    >
                      <v-icon left>mdi-pencil</v-icon>
                      Archive
                    </v-btn>
                  </td>
                    
                  </tr>
                </template>
    </v-data-table>
    <!-- Receiving Account here -->
  
       <!--Start Date Received Modal-->
   
       <!--End-->
       <!--Start Time Received Modal-->
      
    
     <v-dialog v-model="showDialog4" max-width="1000px">
      <v-card 
          prepend-icon="mdi-account-multiple-plus" 
          title="UPDATE 1"
          class ="pt-3"
          subtitle=" ">
          <v-container class="justify-center ">
     
          <v-row>
          <v-col>
            <v-select
              label="FAD Sub Units"
              :items="fadSubUnits" 
              item-title="name"      
              item-value="id" 
              :rules="[requiredValidator]"
              outlined
              v-model="subunitId2"   
              @update:model-value="handleSubunitChange"
            />
          </v-col>
          <v-col>
               <v-select 
                label="Process Owner" 
                :items="processOwners.length ? processOwners : [{ id: null, name: 'No available owners' }]"
                  item-title="name"
                  item-value="id"
                  :rules="[requiredValidator]"
                  outlined
                v-model="assigntoId"
              />
            </v-col>
          </v-row>
          <v-row>
            <v-col>
               <v-date-input 
               label="Date Forwarded"
               v-model="DateForwarded_FAD" 
               :rules="[requiredValidator]"
             ></v-date-input>
         
            </v-col>
            <v-col>
          <!--old date forwarded textfield
           <v-text-field
                v-model="DateForwarded_FAD"
                label="Date Forwarded"
                readonly
                :value="DateForwarded_FAD ? format(DateForwarded_FAD, 'yyyy-MM-dd') : ''"
                @click="DateForwarded_FAD_Dialog = true"
              />
          
          old time forwarded textfield
           <v-text-field
              v-model="TimeForwarded_FAD"
              label="Time Forwarded"
              readonly
              @click="RetimeDialogForwarded2 = true"
            ></v-text-field>
          --> 
                <v-text-field
              v-model="TimeForwarded_FAD"
              label="Time Received"
              type="time"
            ></v-text-field>
            </v-col>
          </v-row>
          <v-row>
             <v-col>
              <v-text-field
                v-model="downtimeValue"
                label="Downtime"
                type="number"
              ></v-text-field>
            </v-col>
            <v-col>
              <v-text-field
                v-model="downtimeRemark"
                label="Downtime Remark"
                type="text"
              ></v-text-field>
            </v-col>
          </v-row>
          <v-row>
            <v-col>
              <v-select 
                label="Type of Downtime" 
                :items="type_of_downtime" 
                item-title="title" 
                item-value="value"
                :rules="[requiredValidator]" 
                outlined 
                v-model="DowntimeType"
              ></v-select>
            </v-col>
            <v-col>

            </v-col>
          </v-row>
        </v-container>
        <v-divider></v-divider>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn class="mr-5 my-2" text="Update" color="Primary" prepend-icon="mdi-pencil" @click="updateFAD"></v-btn>
          <v-btn class="mr-5 my-2" text="Close" variant="plain" prepend-icon="mdi-close" @click="showDialog4 = false"></v-btn>
        </v-card-actions>
      </v-card>
     </v-dialog>
<!-- Time forwarded Dialog-->

      <!-- End of Dialog -->
      <v-dialog v-model="successDialog" width="400">
        <v-card color="" class="pa-4">
          <v-card-title class="text-h6 text-green-darken-3">
            <v-icon left color="green-darken-2" class="mr-2">mdi-check-circle</v-icon>
            Update Successful
          </v-card-title>
          <v-card-text class="text-body-1">
            The record has been successfully updated.
          </v-card-text>
          <v-card-actions class="justify-end">
            <v-btn color="green-darken-2" variant="elevated" @click="reloadPage">
              OK
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
  <ConfirmDialog v-model:is-dialog-visible="isDialogVisible"  
    text="Are you sure you want to archive scoreboard record?" title="Archive Scoreboard"
    @confirm="onConfirmDelete"></ConfirmDialog>
    <DeleteSuccessDialog 
      v-model="deleteSuccessDialog"
      @after-close="router.push('/scoreboard')" 
    />

    <DeleteErrorDialog 
      v-model="deleteErrorDialog"
      :message="deleteErrorMessage"
    />

</template>