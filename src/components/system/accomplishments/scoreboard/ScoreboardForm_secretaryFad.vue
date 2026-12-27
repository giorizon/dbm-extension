<script setup>
import '@/assets/scoreboard.css'
import ScoreboardFormDialog from './ScoreboardFormDialog.vue'
import SuccessDialog from './SuccessDialog2.vue'
import ErrorDialog from './ErrorDialog.vue'
import { useForwardToReleasingLogic } from '@/utils/secretaryLogic.js'

const props = defineProps({
  dmsReferenceNumber: String,
  dateReceived: String,
  report: String,
  subunit: String,
  reportSource: String,
  scoreboardId: String,
  processId: String,
  agencyName: String 
})

const {
  refVForm,
  formAction,
  prescribedPeriodValues,
  validationError,
  isSuccess,
  levels,
  selectedLevel,
  busy,
  selDateForwarded,
  dateForwardedDialog,
  formattedDateForwarded,
  selectedTimeForwarded,
  timeDialogForwarded,
  downtimeChecker,
  downtimeValue,
  remark,
  showDialog,
  ard_remark,
  handleFormSubmitFAD,
  confirmedfunction,
  routePage,
} = useForwardToReleasingLogic(props)
</script>

<template>
  <v-card>
   
    <v-card-text>
     
        <v-form ref="refVForm" @submit.prevent="handleFormSubmitFAD">
         <v-row>
          <v-col>
            <p class="ms-4 text-wrap">
              DMS Reference Number: <b style="padding-left: 10px;">{{ dmsReferenceNumber }}</b>
            </p>
            <p class="ms-4 text-wrap">
              Date Received: <b style="padding-left: 10px;">{{ dateReceived }}</b>
            </p>
            <p class="ms-4 text-wrap">
              Report: <b style="padding-left: 10px;">{{ report }}</b>
            </p>
            <p class="ms-4 text-wrap">
              Sub Unit: <b style="padding-left: 10px;">{{ subunit }}</b>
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
              <b style="color: red">Submit with Downtime</b>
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
          <v-col>
            <v-select
              v-model="selectedLevel"
              :items="levels"
              label="Select Level"
              outlined
            ></v-select>
          </v-col>
          <v-col></v-col>
        </v-row>

        <v-row>
          <v-col cols="5">
            <v-text-field
              v-model="selDateForwarded"
              label="Date Forwarded"
              prepend-icon="mdi-calendar"
              readonly
              :value="formattedDateForwarded"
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

        <v-row dense>
          <v-spacer></v-spacer>
          <v-alert v-if="validationError" type="error" class="mb-3">
            {{ validationError }}
          </v-alert>
          <v-btn
            text="Submit to Releasing"
            type="submit" :loading="busy" :disabled="busy"
            color="green-darken-4"
          >
          </v-btn>
        </v-row>
      </v-form>

      <!-- ARD not available dialog -->
      <v-dialog v-model="showDialog" max-width="500">
        <v-card>
          <v-card-title class="text-h6">
            Confirm Assistant Regional Director is not available.
          </v-card-title>
          <v-card-text>
            <v-row>
              <v-text-field
                v-model="ard_remark"
                label="Enter Remarks"
                type="text"
              ></v-text-field>
            </v-row>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="grey" @click="showDialog = false">Cancel</v-btn>
            <v-btn color="blue-darken-4" @click="confirmedfunction">Confirm</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <SuccessDialog v-model="isSuccess" @closed="routePage" />
      <ErrorDialog
        :isOpen="formAction.formErrorMessage.length !== 0"
        :errorMessage="formAction.formErrorMessage"
        @on-close="formAction.formErrorMessage = ''"
      />
    </v-card-text>
  </v-card>
</template>
