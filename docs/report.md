# Cover Page

![Frontline DNS Logo](FrontlineDNSLogo.png)

Team Members: Cole Amacker, Tim Heiser, Veronica Rine, 
James Yoho, Isaiah Zimmerman

December 5<sup>th</sup>, 2026

## Introduction
The military operates a large number of devices on closed, air-gapped networks. Because these environments cannot reach external infrastructure, the software used often lags behind the commercial industry and hostname mappings are often scattered in Excel spreadsheets. Additionally, the air-gapped networks often block standard broadcast discovery protocols, which can make it harder to keep track of the health of a network. Our platform will work within these constraints to upgrade the outdated systems that are currently in place.

Our platform replaces manual tracking by giving TurbineOne engineers and military personnel an integrated, locally hosted DNS and network management tool. The application pairs authoritative local DNS resolution for both IPv4 and transitional IPv6 allocations with bidirectional Excel import and export utilities to ease migration. Through a centralized web dashboard, administrators can manage user access across segmented subnetworks, review and approve device registration requests, and maintain clear records of device ownership. To support day-to-day operations in constrained environments, the software also provides active reachability testing, node health checks, and persistent metadata logging, giving field teams immediate visibility into device connectivity and hardware status without external dependencies.

## Representative Tasks
The list of tasks below is intended to give a sample of what types of use cases our platform will have. We hope that the list is thorough, but it is not meant to be a comprehensive technical list of tasks.  


### 1: Health Checks - Diagnosing and Fixing (MVP)
James, a field engineer onsite at a military base, receives a notification by text that a device on the network he is assigned to is down. He quickly pings the device to confirm that it is down. He then locates the device and is able to diagnose the issue. After fixing the issue, the device history is updated and James closes the device ticket relating to that issue.

### 2: Health Checks - Topology Analysis
Tim is a senior field engineer in charge of a large military base network, who receives notifications for a large part of the network going down suddenly. To diagnose what might be causing a problem for such a large chunk of the network, he pulls up the automatically generated topology map for the network (this map is generated from the information provided by the network administrator).

After pulling up the topology map, Tim notices that all the devices that are down are part of one subnetwork, all routing through a single router that is also down. Tim sends a ping to this router, and gets no response, realizing that this is the likely failure point. Tim then checks the metadata to see what engineers are responsible for this part of the network. He sends notifications to James and Veronica, and they rush to diagnose and fix the issue.

### 3: Admin Dashboard - Excel Upload (MVP)
Matt is an admin working on setting up a device on a military network on a base in California. He has a list of all the devices that need to be added to the network, but they are in the military’s standard Excel spreadsheet format. Matt uploads the Excel sheet of devices he has to f-dns. The f-dns application then automatically takes this data and uses it to generate the network to a DNS server or servers with all of the devices in the dataset, tracking each device’s IP, assigning each a domain name, and attaching all provided metadata. Soldiers on the base may now use domain names to communicate with devices instead of relying solely on IP addresses.

### 4: Admin Dashboard - Excel Export (MVP)
James must present to his team information on the devices in his subnetwork. Using f-dns, he exports the devices, their IP addresses, and their metadata to an Excel spreadsheet, deselecting any devices he does not want in the report. He now has an Excel spreadsheet with all the device data he needs which he can use to generate charts and tables for his presentation.

### 5: Admin Dashboard - Network Update (MVP)
Veronica, a field engineer at T1, needs to add a laptop to a subnetwork she oversees at a military base. She has the IPv4, planned domain name, and a couple pieces of metadata information that need to be attached to the device on the network. With this information she opens a request to add the device to the network, manually putting in its details. She submits the request, which then sends a notification to Matt, her admin.

### 6: Admin Dashboard - Admin Approval (MVP)
Matt has received a notification that Veronica has requested to add a laptop. From the notification, he pulls up the request. Upon review of the request, he notices some of the metadata on the laptop Veronica wants to add is incorrect. He then edits the incorrect metadata, approving the request after the change is made. The changes go through and the network is updated.

### 7: 
Zimms is a soldier who was just deployed to a military base out in the field somewhere. He's not particularly technical, but he came to the base with several computers he needs to get online. He needs to be able to get his devices communicating with a couple other desktops on base, and some drones that are heading to the field soon. As soon as he gets on base, he pulls up frontline DNS and submits requests to add each of his devices. An admin is notified of his request to add the devices, and they are quickly approved. As soon as his devices are approved, Zimms pulls up the network and checks on the devices that he needs to get connected with. He sees that his laptops can only communicate with that group of devices through specific communication protocols. Based on that information he is able to open a terminal on his device and run the appropriate protocol which allows him to get his device transferring critical information to the other devices, without having to do any guesswork.

### 8:
Cole is an officer in charge of a group of soldiers setting up at a military base. They are coming with several trucks full of a variety of devices that all need to be hooked up to the network on base. As soon as Cole is onsite, he quickly sets up one laptop, and as an admin uploads a spreadsheet of all of the devices that are supposed to be coming on base with him and his squad. F-DNS takes in the Excel sheet, but detects that there are a few repeated devices on it, and flags those devices. After fixing the repeat devices, Cole approves the upload and the domain names of all of the devices are automatically registered in the network's DNS server. Immediately after the devices are added to the device list, FDNS starts monitoring the devices with periodic pinging to determine the status of each device. Additionally, Cole can now pull up the topology map of the network to make sure everything is linked about how he expected, and he can see a clear visualization of the network and the connections between the devices.

### 9: Core DNS Resolution - Domain Access Without Opening F-DNS (MVP)
Isaiah, an operations soldier stationed at the field base, needs to upload a document to the command post's local file server. Earlier that morning, an S6 engineer had to reassign the file server to a different IPv4 address and updated the record in F-DNS. Without ever opening the F-DNS web application or asking anyone for the new IP address, Isaiah opens his browser and navigates directly to `ops-files.base.mil`. In the background, his laptop queries the F-DNS server, which automatically resolves the domain name to the server's current IPv4 address. Isaiah connects and uploads his debrief immediately, benefiting from reliable, human-readable addressing without needing to memorize raw IP addresses or interact with the management interface.

### 10: System Logging - Debugging Device Failures
Tim, an S6 network engineer, receives a report that a device has been dropping off the network intermittently throughout the morning (even though this device is stationary and shouldn't be having network issues). He opens F-DNS and navigates to the logging view, filtering the log entries by the relay's hostname to investigate the outage. In the log table, Tim sees a chronological history showing when the relay was originally registered, which user registered it, any subsequent IP or metadata modifications, and exact timestamps for every failed periodic ping check. By comparing the ping failure timestamps against the registration and update logs for the upstream switch, Tim identifies that the dropouts began immediately after a recent update to the device information, allowing him to pinpoint and resolve the fault without guesswork.

## Related Work
We believe that our product can be of greater use to TurbineOne than any existing open-source product, but many similar products already do exist. This section will give an overview of similar products and show how our product will be a unique combination of features from various existing products. 

### Product 1 - SolarWinds
SolarWinds [1] is an IP address manager that provides much of the same functionality we are looking to build in our own product. SolarWinds is designed as a modern alternative to keeping IP and DNS information in spreadsheets that can become difficult to manage at larger scales. It provides a user interface that allows network administrators to look at available IP addresses and monitor the status and usage of active addresses. Additionally, SolarWinds actively scans networks in order to perform health checks and record various pieces of metadata about network devices. 

Although the features listed above are very similar to the features we plan on building into our product, the foundational aspect of our product is a DNS server, whereas SolarWinds is an IP address manager. Because of this, SolarWinds offers a wider range of features than TurbineOne needs, and the extensive software suite comes with a high price tag, which is overkill for our specific use case. Additionally, since TurbineOne works with DoD customers, there are more stringent requirements for software, and a smaller, locally hosted piece of software will offer more flexibility.

### Product 2 - Infoblox DDI
Infoblox [2] aligns almost exactly with our product's goal, but it once again has a wider scope and more robust set of features than TurbineOne needs. Infoblox's service includes the management of DNS, DHCP, and IP addresses. Infoblox emphasizes its ability to manage networks that are transitioning from IPv4 to IPv6, which is one of the goals of our product as well.

Although the software Infoblox creates has largely the same purpose as the product we want to build, the scale, deployment footprint, and operational overhead of the two products differ significantly. TurbineOne is a quickly growing company that works with a variety of military customers, and its need is for a piece of software that can be quickly deployed in a variety of locations (we will aim to do this by having our product deployable through a Docker container). Infoblox is an industry leader in network management, but its product is bulky and expensive. Our goal is to create a product that is streamlined to a narrower set of needs and easily deployable in an offline setting. 

### Product 3 - Auvik 
Auvik [3] is a network monitoring platform that focuses on the live state of the network instead of managing IP addresses and DNS servers. Our product will be considerably different from Auvik because we are primarily interested in providing TurbineOne with an easily managed DNS server and network monitoring capabilities. However, Auvik does put a significant focus on network topology maps that allow users to see the network layout, network links, and the paths that network traffic flows through. This feature is not included in our MVP, but it is something that we hope to implement in some form after completing other basic aspects of our product. Because different devices in TurbineOne's networks will be mobile, we hope that our product will include a tool to visualize how the network links change as devices move. 

### Product 4 - CoreDNS
CoreDNS [4] is a lightweight Go-based DNS server. The software is modularized into plugins, so users can choose different plugins based on individual use cases, which keeps CPU usage low. CoreDNS is open source and containerized, so it can be easily deployed with minimal setup time. Our product will strive to be similar to CoreDNS, but with a few added features such as an administrative dashboard and network monitoring. The architecture of our product is especially similar to CoreDNS because our software will be written in Go and deployable in a Docker container.

### Product 5 - Steam (Login Interface)
Steam's web login page [5] presents a clean, structured sign-in card that separates standard credential entry (`SIGN IN WITH ACCOUNT NAME` and `PASSWORD`) from secondary authentication methods (Figure 1). Steam provides clear typography, a large accent-colored "Sign in" button, and an explicit error banner directly beneath the button when an account name or password is incorrect, preserving the entered username so the user does not have to retype both fields. We will adopt this clean visual hierarchy, prominent primary submit button, and username-preserving error feedback in the F-DNS login screen to minimize frustration and reduce typing errors during time-sensitive troubleshooting.

At the same time, Steam enables a "Remember me" checkbox by default and dedicates the right half of the card to a mobile app QR scanner, along with a bright promotional banner below the form encouraging new account creation. On shared field laptops or tactical operations center workstations, keeping sessions remembered by default creates an unnecessary security risk—especially if an S6 administrator forgets to sign out and leaves privileged DNS controls accessible to a standard user. In F-DNS, we will eliminate the QR-code login option and account-creation footer, omit persistent "Remember me" sessions in favor of explicit session timeouts, and restrict the login screen strictly to DoD ID and password authentication.

![Steam sign-in screen](steam-login.png)

*Figure 1: Steam login screen illustrating the account-name and password form, default "Remember me" checkbox, and mobile QR-code panel (insert screenshot).*

### Product 6 - Spotify (Sidebar Styling)

The Spotify desktop and web application [6] pairs a separate left navigation scrollbar with a clean, dark-themed list view that aligns primary titles and secondary metadata into consistent columns (Figure 2). As the cursor moves over the table, Spotify highlights the entire horizontal row in a lighter surface shade, giving immediate visual feedback about which item is currently focused and helping the eye track information cleanly across wide screens. We will adopt this persistent left navigation layout, dark-mode contrast hierarchy, and full-row hover highlighting in the sidebar in order to make site navigation intuitive for our users.

Spotify relies on subtle, hidden interactions inside its list rows—requiring a double-click (or clicking a tiny play icon that only appears on hover) to trigger the primary action, while burying secondary options behind a three-dot overflow icon on the far right. Given the nature of our application, we plan on including more data in the initial views for devices and tickets, and only rarely accessed information will be hidden behind a secondary screen.

![Spotify desktop list view and sidebar](spotify.png)

*Figure 2: Spotify interface showing the persistent left sidebar, aligned metadata columns, and full-row hover highlighting (insert screenshot).*


## Results from User Testing of UI Version 1.0 

### Testing Procedure
We asked eight testers to add a device, and six testers to find their device on the topology map, as these are some of the most common tasks users will perform. Two testers were asked to import or export device information to or from an Excel spreadsheet. The two questions we asked each of our testers were: 1) How easy was it to accomplish this task on a scale of 1=difficult to 5=easy? and 2) Is there anything you would change to make it easier?

### Participants
A total of nine people participated in the FDNS UI testing. Two computer science students, six other students, and Mr. Amacker, our client, completed the testing. The target audience will be a mix of technical and non-technical people, so we used a similar mix for user testing.

### Results
All eight testers were able to add a device. However, several of them were not familiar with computers and needed an example of what was supposed to go in each field. For example, when asked for an IPv4 address, we instructed them to enter ‘127.0.0.7’. The average time it took the testers to add a device was 1 minute and 4 seconds, with the fastest time being 52 seconds and the slowest being 1 minute and 27 seconds.

All six testers were able to find their device in the topology quickly, without assistance. The average time it took the testers to find their device was 5 seconds, the fastest being 2 seconds, and the slowest being 8 seconds.

Both testers were able to quickly find where to import their Excel sheet to FDNS without assistance. It took one tester 13 seconds to find it, and the other 6 seconds. Both testers were able to find where to export an Excel sheet without assistance, but it took significantly longer than expected. The first took 1 minute and 11 seconds, and it took the second 1 minute and 31 seconds to find the export button. Some unexpected behavior was that three of the users completely ignored the side bar and only utilized buttons on the main section of the page.

On a scale of 1 being hardest and 5 being easiest, the testers reported an average of 4.3 on ease of use. However, two testers – notably including Mr. Amacker – returned a 3, one tester scored a 4, two other testers returned 4.5, and the final four testers ranked the ease at 5. See the graph below.

![UI Testing Graph](UITestingGraph.png)

Our UI tester suggested that we provide placeholder text for the fields in the Add Device form, choose a more accurate word than ‘template’ in ‘Download Excel template’ button, and change the title of the Import Inventory page.

## Improvements from UI Version 1.0 to Version 2.0

### Potential Improvements
Because testers struggled with determining the proper formatting of the form fields for the Add a Device task, particularly IPv4 addresses, we added placeholder text in the fields for the Add Device form.

![UI Change 1 Before](uichange1before.png)
![UI Change 1 After](uichange1after.png)

This design is better because it makes it easier and quicker for users to know what information goes in which field.

Given that it took users longer than it should have to find where to export device information to Excel, we realized we need to relabel some tabs and buttons to make it clearer that they can export device information in the same location that they import it.

![UI Change 2 Before](uichange2before.png)
![UI Change 2 After](uichange2after.png)

This will reduce the time it takes for users to find where to export devices and streamline the process.

## Bibliography
[1] SolarWinds Worldwide, LLC, "IP Address Manager (IPAM)," SolarWinds. Available: https://www.solarwinds.com/ip-address-manager/. [Accessed: Sep. 24, 2026].

[2] Infoblox, "DDI Solutions: DNS, DHCP, and IP Address Management," Infoblox. Available: https://www.infoblox.com/solutions/. [Accessed: Sep. 24, 2026].

[3] Auvik Networks Inc., "Automated Network Mapping Software," Auvik. Available: https://www.auvik.com/network-management-software/network-mapping-software/. [Accessed: Sep. 24, 2026].

[4] CoreDNS Authors, "CoreDNS: DNS and Service Discovery," CoreDNS. Available: https://coredns.io/. [Accessed: Sep. 24, 2026].

[5] Valve Corporation, "Sign In," Steam. [Online]. Available: https://store.steampowered.com/login/. [Accessed: Dec. 5, 2026].

[6] Spotify AB, "Spotify Web Player," Spotify. [Online]. Available: https://open.spotify.com/. [Accessed: Dec. 5, 2026].