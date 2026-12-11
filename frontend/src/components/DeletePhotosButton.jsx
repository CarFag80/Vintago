import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function DeletePhotosButton({ className = "" }) {
  const { state, dispatch } = useJourney();
  const { t } = useI18n();
  if (state.photos.length === 0) return null;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          data-testid="delete-loaded-photos"
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-red-200 bg-white px-5 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors ${className}`}
        >
          <Trash2 size={16} />
          {t("photos_admin.delete_all")}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="bg-vintago-sand border border-vintago-border rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-vintago-ink">
            {t("photos_admin.delete_all_title", state.photos.length)}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-vintago-ink-soft leading-relaxed">
            {t("photos_admin.delete_all_body", state.stops.length)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-[44px] rounded-full border-vintago-border bg-transparent text-vintago-ink-soft">
            {t("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            data-testid="delete-loaded-photos-confirm"
            className="min-h-[44px] rounded-full bg-red-600 hover:bg-red-700 text-white"
            onClick={() => {
              dispatch({ type: "REMOVE_ALL_PHOTOS" });
              toast.success(t("photos_admin.delete_all"));
            }}
          >
            {t("photos_admin.confirm_delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
