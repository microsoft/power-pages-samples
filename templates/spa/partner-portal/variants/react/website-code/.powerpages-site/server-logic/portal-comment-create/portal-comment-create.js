// Server Logic: portal-comment-create
// Purpose: Create a scoped portal note and its authenticated sender in one operation.

function post() {
  try {
    Server.Logger.Log('portal-comment-create POST called');
    var isGuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if (!Server.User || !isGuid(Server.User.contactid)) throw new Error('Authentication required.');

    var parse = (response, allowEmpty) => {
      var r = typeof response === 'string' ? JSON.parse(response) : response;
      if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('Invalid Dataverse response.');
      var status = r.StatusCode === undefined ? 200 : Number(r.StatusCode);
      if (!Number.isInteger(status) || status < 200 || status >= 300 || r.IsSuccessStatusCode === false || r.ServerError) {
        throw new Error('Dataverse request failed (' + status + ').');
      }
      var body = r.Body === undefined ? r : r.Body;
      if (typeof body === 'string') body = body.trim() ? JSON.parse(body) : null;
      if (body == null && allowEmpty) body = {};
      if (!body || typeof body !== 'object' || Array.isArray(body) || body.error) throw new Error('Invalid Dataverse response body.');
      if (allowEmpty && r.Body === undefined && r.StatusCode === undefined && r.IsSuccessStatusCode !== true && !isGuid(body.activityid)) {
        throw new Error('Unconfirmed Dataverse write.');
      }
      return { body: body, headers: r.Headers || {} };
    };
    var input = JSON.parse(Server.Context.Body || '{}');
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid note.');
    var targets = {
      opportunity: ['opportunities', 'opportunityid', 'regardingobjectid_opportunity_adx_portalcomment'],
      contact: ['contacts', 'contactid', 'regardingobjectid_contact_adx_portalcomment'],
      account: ['accounts', 'accountid', 'regardingobjectid_account_adx_portalcomment'],
    };
    var target = typeof input.regardingType === 'string' && Object.hasOwn(targets, input.regardingType) ? targets[input.regardingType] : null;
    if (!target || !isGuid(input.regardingId) || typeof input.text !== 'string' || !input.text.trim()) {
      throw new Error('A valid regarding record and note are required.');
    }

    var me = parse(
      Server.Connector.Dataverse.RetrieveRecord('contacts', Server.User.contactid, '$select=contactid,statecode,adx_partnercontactrole,_parentcustomerid_value', true),
    ).body;
    if (
      !isGuid(me.contactid) ||
      me.contactid.toLowerCase() !== Server.User.contactid.toLowerCase() ||
      me.statecode !== 0 ||
      !isGuid(me._parentcustomerid_value) ||
      [756150000, 756150001, 756150002].indexOf(me.adx_partnercontactrole) < 0
    ) {
      throw new Error('An active partner contact is required.');
    }
    var regarding = parse(Server.Connector.Dataverse.RetrieveRecord(target[0], input.regardingId, '$select=' + target[1], true)).body;
    if (!isGuid(regarding[target[1]]) || regarding[target[1]].toLowerCase() !== input.regardingId.toLowerCase()) {
      throw new Error('The regarding record is not available.');
    }

    var payload = {
      description: input.text.trim(),
      adx_portalcommentdirectioncode: 1,
      adx_portalcomment_activity_parties: [
        { 'partyid_contact@odata.bind': '/contacts(' + Server.User.contactid + ')', participationtypemask: 1 },
      ],
    };
    payload[target[2] + '@odata.bind'] = '/' + target[0] + '(' + input.regardingId + ')';
    var creationAttempted = true;
    var created = parse(Server.Connector.Dataverse.CreateRecord('adx_portalcomments', JSON.stringify(payload)), true);
    var values = Object.keys(created.headers)
      .filter(name => ['entityid', 'odata-entityid', 'location'].indexOf(name.toLowerCase()) >= 0)
      .map(name => created.headers[name]);
    values.push(created.body.activityid);
    for (var value of values) {
      if (typeof value !== 'string') continue;
      var match = /^(?:\{)?([0-9a-f-]{36})(?:\})?$/i.exec(value) || /\(([0-9a-f-]{36})\)(?:\?.*)?$/i.exec(value);
      if (match && isGuid(match[1])) {
        Server.Logger.Log('portal-comment-create POST completed');
        return JSON.stringify({ status: 'success', id: match[1] });
      }
    }
    throw new Error('Create returned no valid note id.');
  } catch (err) {
    Server.Logger.Error('portal-comment-create POST failed: ' + err.message);
    return JSON.stringify({
      status: 'error',
      method: 'POST',
      message:
        typeof creationAttempted !== 'undefined' && creationAttempted
          ? 'Creation could not be confirmed. Check the list before trying again to avoid duplicates.'
          : 'The note could not be added. Check your access and note text, then try again.',
    });
  }
}
