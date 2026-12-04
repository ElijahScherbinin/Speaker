const appRoot = document.querySelector<HTMLDivElement>('#app');

if (appRoot === null) {
  throw new Error('Application root element is missing');
}

const placeholderHeading = document.createElement('h1');
placeholderHeading.textContent = 'Speaker';

const placeholderStatus = document.createElement('p');
placeholderStatus.textContent = 'English speaking practice workspace is being prepared.';

appRoot.append(placeholderHeading, placeholderStatus);
