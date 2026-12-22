export function ContestJuryBadges({ organizerParticipates, jurySeesSubmissions }: {
  organizerParticipates: boolean;
  jurySeesSubmissions: boolean;
}) {
  return <div className="kit-contest-jury" aria-label="Условия жюри">
    <span className={`kit-contest-jury-chip ${organizerParticipates ? "" : "is-muted"}`}>
      {organizerParticipates ? "Жюри участвует" : "Жюри не участвует"}
    </span>
    {jurySeesSubmissions && <span className={`kit-contest-jury-chip ${organizerParticipates ? "is-warning" : "is-muted"}`}>
      Жюри видит все посылки
    </span>}
  </div>;
}
