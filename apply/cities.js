/* City invitation forms.
   pages is how many pages the embedded form navigates through before confirmation.
   Read from the viewform document, then checked against the rendered form:
   FB_PUBLIC_LOAD_DATA_[1][15] is [2] on every city, and the live form shows
   "Page 1 of 2". The first page is the description. The questions are the second
   page. A type-8 section header appears only once, at the start of the questions.
   The iframe fires one load per page, then one more load on the confirmation
   screen. Lead fires when the load count reaches pages + 1.
   Raise or lower pages here if a form gains or loses a page.
   formId is the id in docs.google.com/forms/d/e/<formId>/viewform.
   Resolved with curl -sIL from the short links already in the site.
   Do not edit the forms. */
window.TBD_CITIES = {
  delhi: {
    name: "Delhi",
    formId: "1FAIpQLSe-5aEhty2oYazT-6YUhA-GzEXi1w8yXt4VTtjKmjbNCTwFQQ",
    pages: 2
  },
  bombay: {
    name: "Bombay",
    formId: "1FAIpQLSeYN_orxuSM2oMSAlemk7lmAXkI3SV-NtIKkTmXRcxN8915Bg",
    pages: 2
  },
  bengaluru: {
    name: "Bengaluru",
    formId: "1FAIpQLSeOmRzh8oDVehdVauDcbmUsJTYla-mTBYo_91mjRAtQsW8XYw",
    pages: 2
  },
  hyderabad: {
    name: "Hyderabad",
    formId: "1FAIpQLSfxvEYjC3n-QlaSp0Pr9OI0PZZEDAD3ie2fOqYaoi1nsL_BfA",
    pages: 2
  },
  pune: {
    name: "Pune",
    formId: "1FAIpQLSfwmIeohvzqU70kCQb7nO8TK_nGo08dxN8ADFaVm_DXOrw5lw",
    pages: 2
  },
  dubai: {
    name: "Dubai",
    formId: "1FAIpQLSciugrIEfS9Nbn_DbXxLQbwM_DDVa-JxCEpTPAt75QkY2GVlg",
    pages: 2
  },
  gurgaon: {
    name: "Gurgaon",
    formId: "1FAIpQLSd5_OpA8xkEJroKwkGxhy33zvOlOu8UN3AFrrQWp1_EKypJNQ",
    pages: 2
  }
};
