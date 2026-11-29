(() => {
  const stepIds = [
    "etape-proxmox",
    "etape-vm",
    "etape-reseau-vm",
    "etape-livebox-nat",
    "etape-ip-dns",
    "etape-nginx",
    "etape-https",
    "etape-ssh",
    "etape-tests-externes",
    "etape-k3s"
  ];
  const previous = document.getElementById("previous-step");
  const next = document.getElementById("next-step");
  if (!previous || !next) return;

  const anchors = stepIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  function updatePager() {
    let current = 0;
    for (let index = 0; index < anchors.length; index += 1) {
      if (anchors[index].getBoundingClientRect().top <= 140) current = index;
    }

    if (current === 0) {
      previous.href = `${location.pathname.replace(/guide\/?$/, "")}#top`;
      previous.querySelector(".pager-label").textContent = "Accueil";
    } else {
      previous.href = `#${stepIds[current - 1]}`;
      previous.querySelector(".pager-label").textContent = "Étape précédente";
    }

    if (current >= stepIds.length - 1) {
      next.href = `${location.pathname.replace(/guide\/?$/, "")}#top`;
      next.querySelector(".pager-label").textContent = "Accueil";
    } else {
      next.href = `#${stepIds[current + 1]}`;
      next.querySelector(".pager-label").textContent = "Étape suivante";
    }
  }

  window.addEventListener("scroll", updatePager, { passive: true });
  window.addEventListener("hashchange", updatePager);
  updatePager();
})();
