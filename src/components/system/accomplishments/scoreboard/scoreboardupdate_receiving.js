import supabase from '@/components/system/accomplishments/scoreboard/supabase'
import { format } from 'date-fns'

// assignto_id: pass null to leave the assignee unchanged (used once a record is no longer Pending)
// agency_id:   pass null to leave the agency unchanged
export async function scoreboardUpdate_receiving({ 
 process_id, scoreboard_id, dms_reference_number, datepartforwarded, datepartreceived, timepartforwarded, timepartreceived, assignto_id, agency_id 
}) {
  // A record without a date keeps what it has: only convert a date that was given
  const toTimestamp = (datePart, timePart) => {
    if (!datePart || !timePart) return null;
    const dateFormatted = format(new Date(datePart), 'yyyy-MM-dd')
    return format(new Date(`${dateFormatted}T${timePart}:00`), 'yyyy-MM-dd HH:mm:ss');
  }
  const df_timestamp = toTimestamp(datepartforwarded, timepartforwarded);
  const dr_timestamp = toTimestamp(datepartreceived, timepartreceived);
    console.log("DMS Reference Number", dms_reference_number );
    console.log("process_id", process_id );
    console.log("scoreboard_id", scoreboard_id );
    console.log("Datepartforwarded",datepartforwarded);
     console.log("Datepartreceiving: ", datepartreceived);
    console.log("Timeforwarded", timepartforwarded );
     console.log("Timereceived: ", timepartreceived);
    console.log("Combined Timestamp for date forwarded", df_timestamp);
    console.log("Combined Timestamp for date received", dr_timestamp);
    console.log("assign to", assignto_id );
    console.log("agency", agency_id );
   
  try{
    const processChanges = {}
    if (dr_timestamp) processChanges.date_received = dr_timestamp
    if (assignto_id) processChanges.owner_id = assignto_id
    if (Object.keys(processChanges).length) {
      const { error: updateError1 } = await supabase
        .from('scoreboard_technical_process')
        .update(processChanges)
        .eq('id', process_id)
      if (updateError1) throw updateError1
    }

    const receivingChanges = { dms_reference_number: dms_reference_number }
    if (df_timestamp) receivingChanges.date_forwarded = df_timestamp
    if (dr_timestamp) receivingChanges.date_received = dr_timestamp
    if (agency_id) receivingChanges.agency_id = agency_id
    const { error: updateError2 } = await supabase
      .from('scoreboard_receiving')
      .update(receivingChanges)
      .eq('id', scoreboard_id)

    if (updateError2) throw updateError2
    return { success: true }
  } catch (err) {
    console.error("❌ Error updating scoreboard record:", err)
    return { success: false, error: err }
  }
}