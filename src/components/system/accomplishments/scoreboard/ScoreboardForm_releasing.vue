<script setup>
import { ref, defineProps, onMounted } from 'vue'
import { format } from 'date-fns'
import '@/assets/scoreboard.css'
import ScoreboardFormDialog from './ScoreboardFormDialog.vue'
import SuccessDialog from './SuccessDialog2.vue'
import ErrorDialog from './ErrorDialog.vue'
import { useScoreboardLogic } from './scoreboardLogic.js'
import supabase from './supabase'; 
import { watch } from 'vue';
import { useRouter } from 'vue-router';
import { useBusy, moveStep } from '@/utils/processGuard'

const { busy, once } = useBusy()
const router = useRouter();

const validationError = ref("")
const isSuccess = ref(false)
const formErrorMessage = ref("")
const userDivisionId = ref(null)
const DivisionChiefId = ref(null)

const selDateForwarded = ref(null);
const dateForwardedDialog = ref(false);

const props = defineProps({
  dmsReferenceNumber: String,
  dateReceived: String,
  agencyName: String,
  scoreboardId: String,
  processId: String
});

const {
  //handleDialogFormSubmit,
  //handleFormSubmit,
  formData,
  formAction,
 // isSuccess,
  refVForm,
  RD_NAME,
  prescribedPeriodValues,
  //type_of_downtime,
} = useScoreboardLogic();

const downtimeChecker = ref(false);

formData.dateReceivedRecordSection = ref(format(new Date(), 'yyyy-MM-dd'))
const dateForwardedValue = ref(format(new Date(), 'yyyy-MM-dd'))
const selectedTimeForwarded = ref(format(new Date(), 'HH:mm'))
const timeDialogForwarded = ref(false)

const downtimeValue = ref(null);
const remark = ref(null);
const downtimeFlag = ref(0); 
const userUUID = ref(null);

const newDocument = ref('');
const releasedDocuments = ref([]);

const processId = props.processId;
const scoreboardId = props.scoreboardId;

watch(downtimeChecker, (newVal) => {
  downtimeFlag.value = newVal ? 1 : 0;
});

const fetchLoggedInUser = async () => {
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    console.error("Error fetching user:", error);
    return;
  }
  userUUID.value = data?.user?.id;
  console.log("✅ User UUID:", userUUID.value);
};

const type_of_downtime = ref([])
  // Fetch Type of Transactions from Supabase
const fetchTypeOfDowntime = async () => {
    try {
     
      const { data, error } = await supabase.from('type_of_downtime').select('id, name')
      if (error) {
        alert("error1");
        console.error('Error fetching Type of Downtime:', error)
        return
      }
      type_of_downtime.value = data.map(item => ({
        title: item.name,
        value: item.id
      }))
      console.log("Fetched Downtime Types:", data);
    } catch (err) {
      alert("error2");
      console.error('Unexpected error fetching Type of downtime:', err)
    }
  } 
formData.dmsReferenceNumber = props.dmsReferenceNumber;
formData.dateReceived = props.dateReceived;
formData.agencyName = props.agencyName;
formData.scoreboardId = props.scoreboardId;
formData.processId = props.processId;

// Ensure default values are set on component mount
onMounted(async () => {
  formData.dateForwarded = dateForwardedValue.value;
  fetchTypeOfDowntime();
  await fetchLoggedInUser();      
  await fetchUserDivisionId();    
  await fetchDivisionChiefId();
  selectedTimeForwarded.value = format(new Date(), 'HH:mm');
});
const successMessage = ref("DMS Successfully Released");

const addDocument = () => {
  if (newDocument.value.trim()) {
    releasedDocuments.value.push(newDocument.value.trim());
    newDocument.value = ''; // reset input
  }
};

const removeDocument = (index) => {
  releasedDocuments.value.splice(index, 1);
};


const handleFormSubmit = once(async () => {
  console.log("--- Starting handleFormSubmit ---");
  console.log("selDateForwarded.value:", selDateForwarded.value);
  console.log("selectedTimeForwarded.value:", selectedTimeForwarded.value);

  const dateForFormatting = selDateForwarded.value
    ? format(new Date(selDateForwarded.value), "yyyy-MM-dd")
    : null;

  if (!selDateForwarded.value) {
    validationError.value = "❌ Date Forwarded is required.";
    console.log(validationError.value);
    return;
  }

  if (!selectedTimeForwarded.value) {
    validationError.value = "❌ Time Forwarded is required.";
    console.log(validationError.value);
    return;
  }

  const combinedDateTime = `${dateForFormatting}T${selectedTimeForwarded.value}:00`;
  console.log("📅 Combined DateTime:", combinedDateTime);

  validationError.value = "";
  formErrorMessage.value = "";
  successMessage.value = ""; // Clear previous success messages
  isSuccess.value = false; // Reset success state

  console.log("Scoreboard ID is ", scoreboardId.value); // Access .value for refs
  console.log("formData.processId:", formData.processId);

  const updateData = {
    date_released: combinedDateTime,
    status: "Released"
  };

  try {
    await moveStep(supabase, {
      table: 'scoreboard_technical_process',
      match: { id: formData.processId },
      changes: updateData,
      extras: [
        {
          label: 'downtime',
          run: () =>
            downtimeFlag.value === 1
              ? supabase
                  .from('technical_downtime')
                  .insert([{ downtime: downtimeValue.value, process_id: formData.processId, remark: remark.value }])
              : null
        },
        {
          label: 'released documents',
          run: () =>
            releasedDocuments.value?.length
              ? supabase
                  .from('released_document')
                  .insert(releasedDocuments.value.map((name) => ({ name, scoreboard_id: formData.scoreboardId })))
              : null
        }
      ]
    })
    successMessage.value = "✅ DMS Released Successfully";
    isSuccess.value = true;
  } catch (err) {
    console.error("--- Caught an error in handleFormSubmit ---");
    console.error("Error details:", err);
    formErrorMessage.value = err.message || "Failed to submit the form due to an unknown error.";
    validationError.value = formErrorMessage.value
    isSuccess.value = false; 
  }
});
const routePage = async () => {
    router.push('/dashboard');
}
</script>

<template>
  <v-card>
    <v-card-text>
      <v-form ref="refVForm" @submit.prevent="handleFormSubmit">
        <v-row>
          <v-col>
        
            <p class="ms-4 text-wrap">
              DMS Reference Number: <b style="padding-left: 10px;">{{ dmsReferenceNumber }}</b>
            </p>
            <p class="ms-4 text-wrap">
              Date Received: <b style="padding-left: 10px;">{{ dateReceived }}</b>
            </p>
            <p class="ms-4 text-wrap">
              Agency Name: <b style="padding-left: 10px;">{{ agencyName }}</b>
            </p>
          </v-col>
        </v-row>
        <v-row>
          <v-col>
            <v-checkbox
              v-model="downtimeChecker"
              label="Check for Downtime"
              color="primary"
            ></v-checkbox>
            <span v-if="downtimeChecker">
              <b style = "color: red">Submit with Downtime</b>
            </span>
          </v-col>
        </v-row>
          <transition name="slide-fade">
          <v-row v-if="downtimeChecker">
            <v-col>
              <v-text-field
                v-model="downtimeValue"
                label="Downtime"
                type="number"
              ></v-text-field>
            </v-col>
             <v-col>
              <v-text-field
                v-model="remark"
                label="Downtime Remark"
                type="text"
              ></v-text-field>
            </v-col>
          </v-row>
          </transition>
        <v-row>
          <v-col cols="5">
             <v-text-field
                v-model="selDateForwarded"
                label="Date Forwarded"
                prepend-icon="mdi-calendar"
                readonly
                :value="selDateForwarded ? format(new Date(selDateForwarded), 'yyyy-MM-dd') : ''"
                @click="dateForwardedDialog = true"
              ></v-text-field>
              <v-dialog v-model="dateForwardedDialog" max-width="400">
                <v-card>
                  <v-card-title>Select Date Forwarded</v-card-title>
                  <v-card-text>
                    <v-date-picker 
                      v-model="selDateForwarded" 
                      @update:model-value="dateForwardedDialog = false"
                    />
                  </v-card-text>
                </v-card>
              </v-dialog>
          </v-col>
          <v-col cols="5">
            <v-text-field
              v-model="selectedTimeForwarded"
              label="Time Forwarded"
              type="time"
            ></v-text-field>
          </v-col>
        </v-row>
        <v-row >
            <v-col>
               <v-text-field
                  v-model="newDocument"
                  label="Enter Released Document"
                  dense
                  outlined
                />
            </v-col>
             <v-col>
                 <v-btn color="primary" @click="addDocument" :disabled="!newDocument.trim()">
                  <v-icon left>mdi-plus</v-icon>Add
                </v-btn>
            
            </v-col>
             <v-col>
                 
            </v-col>
          </v-row>
          <v-row>
            <v-col>
            <v-table dense class="mt-4">
                      <thead>
                        <tr>
                          <th class="text-left">#</th>
                          <th class="text-left">Document Name</th>
                          <th class="text-left">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="(doc, index) in releasedDocuments" :key="index">
                          <td>{{ index + 1 }}</td>
                          <td>{{ doc }}</td>
                          <td>
                            <v-btn icon size="small" @click="removeDocument(index)">
                              <v-icon>mdi-close-circle</v-icon>
                            </v-btn>
                          </td>
                        </tr>
                      </tbody>
                    </v-table>
            </v-col>
            <v-col>
            </v-col>
            <v-col>
            </v-col>
          </v-row>
        <!-- Time Picker Dialog for Date Forwarded -->
        <v-dialog v-model="timeDialogForwarded" max-width="400">
        <v-card>
          <v-card-title class="text-center">Select Time</v-card-title>
          <v-card-text>
            <v-time-picker 
              v-model="selectedTimeForwarded"
              format="ampm" 
              ampm-in-title 
              @update:model-value="timeDialogForwarded = false"
            ></v-time-picker>
          </v-card-text>
          <v-card-actions class="justify-center">
            <v-btn text="Close" @click="timeDialogForwarded = false"></v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

        <v-row v-if="prescribedPeriodValues.length !== 0">
          <v-col v-for="(value, _) in prescribedPeriodValues" :key="value.prescribed_periods_id">
            <ScoreboardFormDialog 
              @form-submitted="handleDialogFormSubmit"
              :report="value.report"
              :prescribedPeriod="{
                prescribed_period_value: value.prescribed_period_value,
                prescribed_period_id: value.prescribed_periods_id
              }" 
            />
          </v-col>
        </v-row>
        <v-row>
            <!-- Table to Display Added Documents -->
          
          
        </v-row>
        <v-row dense>
          <v-spacer></v-spacer>
          <v-alert v-if="validationError" type="error" class="mb-3">
            {{ validationError }}
          </v-alert>
          <v-btn 
            text="Release DMS" 
            type="submit" :loading="busy" :disabled="busy" 
            color="green-darken-4"
          >
          </v-btn>
        </v-row>
      </v-form>

      <SuccessDialog v-model="isSuccess" @closed="routePage" />
      <ErrorDialog 
        :isOpen="formAction.formErrorMessage.length !== 0"
        :errorMessage="formAction.formErrorMessage"
        @on-close="formAction.formErrorMessage = ''"
      />
    </v-card-text>
  </v-card>
</template>