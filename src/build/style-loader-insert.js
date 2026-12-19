module.exports = function insertAtTop (element) {
  const parent = document.head || document.body || document.documentElement;
  parent.insertBefore(element, parent.firstChild);
};
