import { ref } from "vue";
import supabase from '@/components/system/accomplishments/scoreboard/supabase';

export const trackProcesses = async () => {
  try {
    const { data, error } = await supabase
     .from('view_document_tracker')
      .select('*')
      .order('date_received', { ascending: false });

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Error fetching system-wide tracking data:', err);
    return [];
  }
};
export const formatDate2 = (dateString) => {
  if (!dateString) return 'N/A';
  
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
};
export const trackingHeaders = ref([
  { title: 'DMS Reference Number', key: 'dms_reference_number' },
  { title: 'Current Level', key: 'level' },
  { title: 'Status', key: 'status' },
  { title: 'Personnel', key: 'owner_name' },
  { title: 'Date Received', key: 'date_received' }
]);

export const fetchSupportServices = async (userUUID) => {
  try {
    const { data, error } = await supabase
      .from('view_support_services_received') // ✅ Matches your SQL View name
      .select('*')
      .eq('owner_id', userUUID); // ✅ Removed .value since it's already unwrapped

    if (error) {
      console.error("❌ Error fetching scoreboard data:", error);
      return [];
    }

    return data; 
  } catch (err) {
    console.error("❌ Unexpected error fetching Supporting Services data:", err);
    return [];
  } 
};

export const fetchPendingFad = async (userUUID) => {
  try {
    const { data, error } = await supabase
      .from('view_fad_pending_process') 
      .select('*')
      .eq('owner_id', userUUID); 

    if (error) {
      console.error("❌ Error fetching scoreboard data:", error);
      return [];
    }

    return data; 
  } catch (err) {
    console.error("❌ Unexpected error fetching Supporting Services data:", err);
    return [];
  } 
};
export const fetchPendingFadSecretary = async () => {
  try {
    const { data, error } = await supabase
      .from('view_fad_pending_process') 
      .select('*')
      .eq('level', 'Secretary'); 

    if (error) {
      console.error("❌ Error fetching scoreboard data:", error);
      return [];
    }

    return data; 
  } catch (err) {
    console.error("❌ Unexpected error fetching Supporting Services data:", err);
    return [];
  } 
};
export const approvalHeaders = [
  { title: 'DMS Ref No.', key: 'dms_reference_number' },
  { title: 'DMS Title', key: 'dms_title' },
  { title: 'Date Received', key: 'date_received' },
  { title: 'Actions', key: 'actions', sortable: false }
]

// 2. Export fetch function (returns data array directly)
export const fetchApprovalList = async (position) => {
  try {
    // Determine which remarks are allowed based on the user position
    let allowedRemarks = ['Approval_Needed', 'Approval_Needed_CAO', 'Approval_Needed_SAO'] // Default/Fallback

    if (position === 'CAO' || position === 'CAO_test') {
      allowedRemarks = ['Approval_Needed', 'Approval_Needed_CAO']
    } else if (position === 'SAO' || position === 'SAO_test') {
      allowedRemarks = ['Approval_Needed', 'Approval_Needed_SAO']
    }

    const { data, error } = await supabase
      .from('scoreboard_receiving_fad')
      .select('*')
      .in('remark', allowedRemarks)

    if (error) {
      console.error('Error fetching approval list:', error)
      return []
    }

    return data || []
  } catch (err) {
    console.error('Unexpected error fetching approval list:', err)
    return []
  }
}
export const fetchUserPosition = async (userUUID) => {
  try {
    const { data, error } = await supabase
      .from('pos_user_profile')
      .select(`
        pos_id,
        position ( name )
      `)
      .eq('user_id', userUUID)
      .maybeSingle();

    // 1. Handle Supabase errors
    if (error) {
      console.error('Error fetching position:', error);
      return null;
    }

    // 2. Format and return the result if data exists
    if (data) {
      return {
        pos_id: data.pos_id,
        position_name: data.position?.name
      };
    }

    return null; // Return null if no user profile was found
  } catch (err) {
    console.error("❌ Unexpected error fetching user position:", err);
    return null;
  } 
};

// First step of an approved FAD document
export const insertFadProcess = async (rowData) => {
  // A process row may already exist if an earlier approval was interrupted
  const existing = await supabase.from('scoreboard_fad_process').select('id').eq('scoreboard_id', rowData.id).limit(1);
  if (existing.error || existing.data.length) return existing;

  return supabase.from('scoreboard_fad_process').insert([
    {
      scoreboard_id: rowData.id,
      status: 'Pending',
      sub_unit_id: rowData.sub_unit_id,
      owner_id: rowData.owner_id,
      date_received: rowData.date_forwarded,
      from_id: rowData.receiver_id,
      remark: rowData.dms_remark
    }
  ]);
};

// Category record that goes with the transaction type
export const insertFadCategory = async (rowData) => {
  const [table, values] = {
    1: ['citizen_charter_received', { cc_id: rowData.subtype_id }],
    2: ['internal_report_received', { internal_id: rowData.subtype_id }],
    3: ['external_report_received', { external_id: rowData.subtype_id }],
    4: ['scoreboard_support_services', { item_id: rowData.subtype_id, others: rowData.ss_others || null }],
    5: ['external_internal_received', { ei_id: rowData.subtype_id }],
    6: ['administrative_commitment_received', { ac_id: rowData.subtype_id }]
  }[rowData.type_id] ?? [];
  if (!table) return null;

  const existing = await supabase.from(table).select('scoreboard_id').eq('scoreboard_id', rowData.id).limit(1);
  if (existing.error || existing.data.length) return existing;
  return supabase.from(table).insert([{ scoreboard_id: rowData.id, ...values }]);
};


