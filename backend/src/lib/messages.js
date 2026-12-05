// SMS wording for trusted people. Calm and plain, with nothing that names this site,
// in case someone else reads the trusted person's phone.

function locationText(lat, lng) {
  const la = Number(lat),
    ln = Number(lng);
  if (
    lat == null ||
    lng == null ||
    !Number.isFinite(la) ||
    !Number.isFinite(ln) ||
    Math.abs(la) > 90 ||
    Math.abs(ln) > 180
  ) {
    return "";
  }
  return ` Location: https://maps.google.com/?q=${la.toFixed(5)},${ln.toFixed(5)}`;
}

export function smsFor(type, name, lat, lng) {
  const who = name ? String(name).slice(0, 30) : "Your friend";
  const loc = locationText(lat, lng);
  switch (type) {
    case "call_me":
      return `${who} needs you to call her now.`;
    case "come_get_me":
      return `${who} needs you to come and pick her up.${loc || " Call her to ask where she is."}`;
    case "call_police":
      return `${who} is not safe. Please call the police on 991 and send them to her.${loc || " Call her to ask where she is."}`;
    case "need_to_talk":
      return `${who} would like to talk. Please call her when you can.`;
    default:
      throw new Error(`unknown message type ${type}`);
  }
}
