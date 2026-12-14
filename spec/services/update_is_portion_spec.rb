require "rails_helper"

RSpec.describe PortionNoteUpdater do 
  subject(:updater) { described_class.new(csv_path: csv_file.path) }
  let(:query_service) { ChangeSetPersister.default.query_service } 

  describe "updates is_portion property" do
    let!(:resource_to_update) { FactoryBot.create_for_repository(:scanned_resource, is_portion: nil) }
    let!(:resource_to_skip) { FactoryBot.create_for_repository(:scanned_resource, is_portion: nil) }
    let(:csv_file) do
        Tempfile.new(["is_portion_report", ".csv"]).tap do |file|
        file.write("URL,is_portion\n")
        file.write("https://example.com/catalog/{resource_to_update.id},true\n")
        file.write("https://example.com/catalog/{resource_to_skip.id},false\n")
        file.rewind
        end
    end

    after { csv_file.unlink }

    it "updates is_portion for rows where is_portion is true" do
      updater.run!

      updated = query_service.find_by(id: Valkyrie::ID.new(resource_to_update.id.to_s))
      skipped = query_service.find_by(id: Valkyrie::ID.new(resource_to_skip.id.to_s))

      expect(updated.is_portion).to be(true)
      expect(skipped.is_portion).to be(false)
    end
  end
end