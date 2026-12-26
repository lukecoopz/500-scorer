import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog'

/** Dialog with Cancel and one action. Closes itself after either; `children` holds any form fields. */
export default function ActionDialog({ open, onClose, title, description, actionLabel, onAction, destructive = false, children }) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent
        className={`glass-strong border-white/10 text-white bg-[#1e2a3b] ${children ? 'p-6 max-h-[90vh] overflow-y-auto' : 'p-8'}`}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-white/70">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel className="border border-white/20 bg-transparent text-white hover:bg-white/10 px-4 py-2 rounded-md">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onAction}
            className={`text-white px-4 py-2 rounded-md ${destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-app-green hover:bg-app-green/90'}`}
          >
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
