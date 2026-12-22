<script setup>
import { ref } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase';

const props = defineProps({
  scoreboardId: { type: Number, default: null },
  dmsReferenceNumber: { type: String, default: '' },
});

const showNotice = ref(false);
const showRemarks = ref(false);
const remarks = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);
const showSuccess = ref(false);

const continueRequest = () => {
  showNotice.value = false;
  showRemarks.value = true;
};

// Closes the modal and erases what was typed
const cancelRemarks = () => {
  showRemarks.value = false;
  remarks.value = '';
  errorMessage.value = '';
};

const submitRequest = async () => {
  if (isSubmitting.value || !remarks.value?.trim()) return;
  isSubmitting.value = true;
  errorMessage.value = '';
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;

    const { error } = await supabase.from('pending_for_archive').insert({
      scoreboard_id: props.scoreboardId,
      owner_id: userData.user.id,
      remarks: remarks.value.trim(),
      status: 'Pending',
    });
    if (error) throw error;

    cancelRemarks();
    showSuccess.value = true;
  } catch (err) {
    console.error('Error submitting archive request:', err);
    errorMessage.value = err.message || 'Failed to submit the request.';
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <v-btn
    color="red-darken-1"
    size="small"
    prepend-icon="mdi-archive"
    :disabled="!scoreboardId"
    @click="showNotice = true"
  >
    Archive
  </v-btn>

  <!-- Notification -->
  <v-dialog v-model="showNotice" max-width="420" persistent>
    <v-card title="Notification" prepend-icon="mdi-alert">
      <v-card-text>You are about to request to archive the transaction</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="plain" @click="showNotice = false">Cancel</v-btn>
        <v-btn color="primary" variant="elevated" @click="continueRequest">Continue</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Remarks -->
  <v-dialog v-model="showRemarks" max-width="500" persistent>
    <v-card title="Archive Request" :subtitle="dmsReferenceNumber" prepend-icon="mdi-archive">
      <v-card-text>
        <v-textarea v-model="remarks" label="Remarks" variant="outlined" rows="4" autofocus />
        <v-alert v-if="errorMessage" type="error" density="compact">{{ errorMessage }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="plain" :disabled="isSubmitting" @click="cancelRemarks">Cancel</v-btn>
        <v-btn
          color="primary"
          variant="elevated"
          :loading="isSubmitting"
          :disabled="!remarks?.trim()"
          @click="submitRequest"
        >
          Submit
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-snackbar v-model="showSuccess" color="success" timeout="3000">
    Archive request submitted.
  </v-snackbar>
</template>
