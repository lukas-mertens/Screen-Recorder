# Bug Recorder privacy

Screen, microphone, optional camera and screenshot data stay in memory until you save, send or discard the capture or close the tab. Downloads remain on disk. Local extension storage holds recorder preferences, device choices and Jira project settings keyed by source hostname. Removing the extension removes its settings.

The active tab permission supports screenshots and source selection. Optional site access and webRequest allow logging HTTP(S) metadata for the chosen tab during recording. Firefox may retain site grants until revoked through extension settings. The log holds up to 5,000 request entries with times, methods, types, status and sanitized URLs. All headers, cookies, request and response bodies, URL credentials, queries and fragments are excluded. Login-like path segments and long or encoded segments are masked. Hostnames and remaining paths may contain private information. Review logs and visible content before sharing.

Submitting a Jira report sends the source origin, report fields, annotated screenshot or original screen recording with audio and optionally the reviewed log to the selected Jira Cloud site. The email and token authenticate the request. The extension does not save either credential. Jira controls access and retention for submitted reports. There is no analytics service.
