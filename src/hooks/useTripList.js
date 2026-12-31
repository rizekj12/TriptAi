import { useNavigate } from "react-router-dom";
import { Trash2, RotateCcw, Download, LogOut } from "lucide-react";
import { useDeleteTrip, useStartGeneration, useDownloadPdf } from "./useTrips";
import { useAuth } from "../context/AuthContext";
import { isSharedTrip } from "../utils/allTrips";

// What every list of trip cards needs (the dashboard and All Trips): which trips are shared
// with the user, each card's ⋮ menu actions, opening a card, and the PDF download's state.
export function useTripList() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const deleteMutation = useDeleteTrip();
  const deletingId = deleteMutation.isPending ? deleteMutation.variables : null;
  const retry = useStartGeneration();
  const pdf = useDownloadPdf();
  const pdfTripId = pdf.isPending ? pdf.variables?.id : null;

  // Trips friends invited the user to (supabase/migrations): view-only, so no Retry/Delete
  const isShared = (trip) => isSharedTrip(trip, user?.id);

  const menuActions = ({ trip, status }) => [
    ...(status === "ready" ? [{ label: "Download PDF", icon: Download, onClick: () => pdf.mutate(trip) }] : []),
    // Leaving happens on the trip's Travel Crew tab, which knows the membership to remove
    ...(isShared(trip) ? [{ label: "Leave trip…", icon: LogOut, danger: true, onClick: () => navigate(`/trip/${trip.id}?section=crew`) }] : []),
  ].concat(isShared(trip) ? [] : [
    ...(status === "failed"
      ? [{ label: "Retry", icon: RotateCcw, onClick: () => retry.mutate({ id: trip.id, formData: trip.itinerary_data?._form_data }) }]
      : []),
    { label: "Delete", icon: Trash2, danger: true, onClick: () => deleteMutation.mutate(trip.id) },
  ]);

  // Props for the ⋮ menu of one card
  const menuProps = (entry) => ({
    actions: menuActions(entry),
    disabled: deletingId === entry.trip.id,
    busy: pdfTripId === entry.trip.id,
  });

  // Clicking a trip opens it: drafts go back to the questionnaire, everything else to the
  // trip page (which shows the itinerary, the loading screen, or the failed screen)
  const openProps = ({ trip, status }) => {
    const open = () => navigate(status === "draft" ? `/drafts/${trip.id}` : `/trip/${trip.id}`);
    return {
      role: "button",
      tabIndex: 0,
      onClick: open,
      onKeyDown: (e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open();
        }
      },
    };
  };

  return { user, isShared, menuProps, openProps, pdf, pdfTripId };
}
