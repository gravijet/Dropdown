; Removes the autostart task when Dropdown is uninstalled.
!macro customUnInstall
  nsExec::Exec 'schtasks /delete /tn Dropdown /f'
!macroend
