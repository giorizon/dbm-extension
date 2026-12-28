<script setup>
import { useTableSearch } from '@/composables/useTableSearch';
import { ref, computed, onMounted } from 'vue';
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
const successText = ref('');
const isDelete = computed(() => selectedRequest.value?.request_type === 'Delete');
const overview = ref(null);

const fetchArchiveRequests = async () => {
  loading.value = true;
  const { data, error } = await supabase
    .from('view_pending_archive')
    .select('*')
    .order('date_request', { ascending: true });
  loading.value = false;

  if (error) {
    console.error('Error fetching requests:', error);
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

// Archives or permanently deletes the document, and marks the request as Accepted
const acceptArchive = async () => {
  if (isAccepting.value) return;
  isAccepting.value = true;

  const { error } = await supabase.rpc('accept_archive_request', {
    p_request_id: selectedRequest.value.request_id,
  });

  isAccepting.value = false;
  showConfirm.value = false;

  if (!error) {
    successText.value = isDelete.value ? 'DMS permanently deleted.' : 'DMS archived.';
    showSuccess.value = true;
    overview.value?.reload(); // the counts changed
  }
  await fetchArchiveRequests();
  if (error) {
    console.error('Error accepting request:', error);
    errorMessage.value = error.message;
  }
};

onMounted(fetchArchiveRequests);

// Search boxes
const { search, filtered: filteredRequests } = useTableSearch(archiveRequests, [
  'dms_reference_number', 'name', 'request_type', 'remarks',
]);
</script>

<template>
  <v-card-text>
    <v-container>
      <DmsOverview ref="overview" class="mb-6" />

      <v-card>
        <v-card-title><b>Archive and Delete Requests</b></v-card-title>
        <v-card-text>
          <v-alert v-if="errorMessage" type="error" density="compact" class="mb-3">
            {{ errorMessage }}
          </v-alert>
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
          <v-data-table :items="filteredRequests" :loading="loading" class="elevation-1">
            <template v-slot:headers>
              <tr>
                <th>DMS Reference Number</th>
                <th>Requestor Name</th>
                <th>Request</th>
                <th>Remark</th>
                <th>Action</th>
              </tr>
            </template>
            <template v-slot:body="{ items }">
              <tr v-for="item in items" :key="item.request_id">
                <td>{{ item.dms_reference_number }}</td>
                <td>{{ item.name }}</td>
                <td>
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="item.request_type === 'Delete' ? 'red-darken-4' : 'orange-darken-3'"
                  >
                    {{ item.request_type }}
                  </v-chip>
                </td>
                <td>{{ item.remarks }}</td>
                <td>
                  <v-btn color="primary" size="small" @click="askToAccept(item)">
                    Accept
                  </v-btn>
                </td>
              </tr>
              <tr v-if="!items.length">
                <td colspan="5" class="text-center">
                  {{ search ? 'No matching transactions.' : 'No pending requests.' }}
                </td>
              </tr>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>
    </v-container>

    <v-dialog v-model="showConfirm" max-width="420" persistent>
      <v-card title="Notification" prepend-icon="mdi-alert">
        <v-card-text>
          <template v-if="isDelete">
            Permanently delete DMS <b>{{ selectedRequest?.dms_reference_number }}</b> and its whole history?
            This cannot be undone.
          </template>
          <template v-else>
            Are you sure you want to archive DMS {{ selectedRequest?.dms_reference_number }}?
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="plain" :disabled="isAccepting" @click="showConfirm = false">No</v-btn>
          <v-btn
            :color="isDelete ? 'red-darken-4' : 'primary'"
            variant="elevated"
            :loading="isAccepting"
            @click="acceptArchive"
          >
            Yes
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="showSuccess" color="success" timeout="3000">
      {{ successText }}
    </v-snackbar>
  </v-card-text>
</template>
