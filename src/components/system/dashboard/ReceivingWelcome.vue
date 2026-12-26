<script setup>
import { ref, onMounted } from 'vue';
import supabase from '@/components/system/accomplishments/scoreboard/supabase';
import '@/assets/dashboard.css';
import DmsOverview from '@/components/common/DmsOverview.vue';

const archiveRequests = ref([]);
const loading = ref(false);
const selectedRequest = ref(null);
const showConfirm = ref(false);
const isAccepting = ref(false);
const errorMessage = ref('');
const showSuccess = ref(false);
const overview = ref(null);

const fetchArchiveRequests = async () => {
  loading.value = true;
  const { data, error } = await supabase
    .from('view_pending_archive')
    .select('*')
    .order('date_request', { ascending: true });
  loading.value = false;

  if (error) {
    console.error('Error fetching archive requests:', error);
    errorMessage.value = error.message;
    return;
  }
  archiveRequests.value = data;
};

const askToAccept = (item) => {
  selectedRequest.value = item;
  errorMessage.value = '';
  showConfirm.value = true;
};

// Marks the document as Archived and the request as Accepted
const acceptArchive = async () => {
  if (isAccepting.value) return;
  isAccepting.value = true;

  const { error } = await supabase.rpc('accept_archive_request', {
    p_request_id: selectedRequest.value.request_id,
  });

  isAccepting.value = false;
  showConfirm.value = false;

  if (!error) {
    showSuccess.value = true;
    overview.value?.reload(); // the document moved to Archived
  }
  await fetchArchiveRequests();
  if (error) {
    console.error('Error accepting archive request:', error);
    errorMessage.value = error.message;
  }
};

onMounted(fetchArchiveRequests);
</script>

<template>
  <v-card-text>
    <v-container>
      <DmsOverview ref="overview" class="mb-6" />

      <v-card>
        <v-card-title><b>Archive Requests</b></v-card-title>
        <v-card-text>
          <v-alert v-if="errorMessage" type="error" density="compact" class="mb-3">
            {{ errorMessage }}
          </v-alert>
          <v-data-table :items="archiveRequests" :loading="loading" class="elevation-1">
            <template v-slot:headers>
              <tr>
                <th>DMS Reference Number</th>
                <th>Requestor Name</th>
                <th>Remark</th>
                <th>Action</th>
              </tr>
            </template>
            <template v-slot:body="{ items }">
              <tr v-for="item in items" :key="item.request_id">
                <td>{{ item.dms_reference_number }}</td>
                <td>{{ item.name }}</td>
                <td>{{ item.remarks }}</td>
                <td>
                  <v-btn color="primary" size="small" @click="askToAccept(item)">
                    Accept
                  </v-btn>
                </td>
              </tr>
              <tr v-if="!items.length">
                <td colspan="4" class="text-center">No pending archive requests.</td>
              </tr>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>
    </v-container>

    <v-dialog v-model="showConfirm" max-width="420" persistent>
      <v-card title="Notification" prepend-icon="mdi-alert">
        <v-card-text>
          Are you sure you want to archive DMS {{ selectedRequest?.dms_reference_number }}?
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="plain" :disabled="isAccepting" @click="showConfirm = false">No</v-btn>
          <v-btn color="primary" variant="elevated" :loading="isAccepting" @click="acceptArchive">
            Yes
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="showSuccess" color="success" timeout="3000">
      DMS archived.
    </v-snackbar>
  </v-card-text>
</template>
