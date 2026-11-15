function getToken() { return localStorage.getItem("se_token"); }

function logout() {
  localStorage.removeItem("se_token");
  localStorage.removeItem("se_user");
  window.location.href = "login.html";
}

// Call at the top of any page that needs a logged-in staff member
function requireLogin() {
  if (!getToken()) { window.location.href = "login.html"; }
}

// Same as fetch(), but sends the login token and logs out if it expired
function authFetch(url, options) {
  options = options || {};
  options.headers = Object.assign({}, options.headers, { Authorization: "Bearer " + getToken() });
  return fetch(url, options).then(function (response) {
    if (response.status === 401) { logout(); }
    return response;
  });
}
