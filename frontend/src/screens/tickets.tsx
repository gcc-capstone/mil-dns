type TicketsProps = {
  onCreateTicketClick?: () => void;
};

export function Tickets({ onCreateTicketClick }: TicketsProps) {
  return (
    <div>
      <h1>Tickets</h1>
      {onCreateTicketClick && (
        <button type="button" onClick={onCreateTicketClick}>
          Create Ticket
        </button>
      )}
      <p>Ticket list view placeholder.</p>
    </div>
  );
}

export default Tickets;