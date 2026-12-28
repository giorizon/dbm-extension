<script setup>
import { ref, computed, onMounted } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase';
import { useDocumentRequests } from '@/composables/useDocumentRequests';

const props = defineProps({
  scoreboardId: { type: Number, default: null },
  dmsReferenceNumber: { type: String, default: '' },
  type: { type: String, default: 'Archive' }, // 'Archive' or 'Delete'
});

const showNotice = ref(false);
const showRemarks = ref(false);
const remarks = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);
const showSuccess = ref(false);
const isCancelling = ref(false);

const { pending, loaded, loadRequests } = useDocumentRequests();
onMounted(loadRequests);

// The pending request on this document, if any
const request = computed(() => pending.value.get(props.scoreboardId));
const canCancel = computed(() => request.value?.mine && request.value.type === props.type);

const isDelete = computed(() => props.type === 'Delete');
const look = computed(() =>
  isDelete.value
    ? { color: 'red-darken-4', icon: 'mdi-delete', word: 'delete' }
    : { color: 'orange-darken-3', icon: 'mdi-archive', word: 'archive' }
);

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
      request_type: props.type,
    });
    if (error) throw error;

    cancelRemarks();
    showSuccess.value = true;
    await loadRequests();
  } catch (err) {
    console.error('Error submitting request:', err);
    // 23505: another request for this document is already waiting
    errorMessage.value =
      err.code === '23505' ? 'This document already has a pending request.' : err.message || 'Failed to submit the request.';
    await loadRequests();
  } finally {
    isSubmitting.value = false;
  }
};

// Withdraws the request, as long as Receiving has not approved it yet
const cancelRequest = async () => {
  if (isCancelling.value || !request.value) return;
  isCancelling.value = true;
  const { data, error } = await supabase
    .from('pending_for_archive')
    .delete()
    .eq('id', request.value.id)
    .eq('status', 'Pending')
    .select('id');
  isCancelling.value = false;

  if (error) {
    alert(error.message);
  } else if (!data.length) {
    alert('This request can no longer be cancelled. It may already have been approved.');
    window.location.reload();
    return;
  }
  await loadRequests();
};
</script>

<template>
  <v-btn
    v-if="canCancel"
    variant="outlined"
    size="small"
    prepend-icon="mdi-undo"
    :loading="isCancelling"
    :title="`Cancel the ${look.word} request`"
    @click="cancelRequest"
  >
    Cancel
  </v-btn>
  <v-btn
    v-else
    :color="look.color"
    size="small"
    :prepend-icon="look.icon"
    :disabled="!scoreboardId || !loaded || !!request"
    :title="request && !request.mine ? 'Someone else has a pending request for this document' : undefined"
    @click="showNotice = true"
  >
    {{ type }}
  </v-btn>

  <!-- Notification -->
  <v-dialog v-model="showNotice" max-width="420" persistent>
    <v-card title="Notification" prepend-icon="mdi-alert">
      <v-card-text>
        You are about to request to {{ look.word }} the transaction
        <template v-if="isDelete">
          <br /><br />
          Once approved, the document and its whole history are <b>permanently deleted</b>.
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="plain" @click="showNotice = false">Cancel</v-btn>
        <v-btn color="primary" variant="elevated" @click="continueRequest">Continue</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Remarks -->
  <v-dialog v-model="showRemarks" max-width="500" persistent>
    <v-card :title="`${type} Request`" :subtitle="dmsReferenceNumber" :prepend-icon="look.icon">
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
    {{ type }} request submitted.
  </v-snackbar>
</template>
